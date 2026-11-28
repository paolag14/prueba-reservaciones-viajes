# Diagnóstico de Incidente en Producción — `POST /reservaciones`

## Resumen del Escenario
* **Fecha y hora:** Viernes, 19:30 hrs (temporada alta).
* **Síntomas:**
  * 12% de las peticiones a `POST /reservaciones` devuelven `HTTP 500 Internal Server Error`.
  * Latencia p95 de la API aumentó de **300 ms a 4,000 ms (4 s)**.
  * Cola `reserva.creada` en RabbitMQ acumuló **15,000 mensajes** y sigue creciendo.
* **Evento reciente:** Hace 60 minutos se desplegó una nueva versión que agregó una columna a la tabla `reservaciones`.
* **Impacto reportado:** Agentes de ventas reportan que el sistema se queda congelado o falla al intentar cerrar reservaciones.

---

## 1. Hipótesis Priorizadas (Ordenadas por Probabilidad e Impacto)

### Hipótesis 1 (Probabilidad: Muy Alta | Impacto: Crítico) — Bloqueo de tabla (`ACCESS EXCLUSIVE LOCK`) o incompatibilidad de esquema por la migración reciente en `reservaciones`
* **Mecanismo:** El despliegue de hace una hora ejecutó un `ALTER TABLE reservaciones ADD COLUMN ...` (posiblemente con `NOT NULL` sin valor por defecto o reescribiendo la tabla en horario pico), o bien el nuevo código envía/lee una columna que no coincide en todas las réplicas/procesos.
* **Cómo explica todos los síntomas:**
  1. Un bloqueo de metadatos o `RowExclusiveLock` en `reservaciones` retiene las transacciones de `POST /reservaciones` (donde además se usa `SELECT ... FOR UPDATE`), disparando la latencia p95 de 300 ms a 4 s.
  2. Al tardar 4 s cada petición, el *pool* de conexiones de Prisma/PostgreSQL se agota (`P2024: Timed out fetching a new connection from the connection pool`), provocando el **12% de errores `500`**.
  3. El **Worker** de notificaciones también consulta/actualiza tablas en PostgreSQL; al encontrar la base de datos saturada y el pool bloqueado, su tasa de consumo (`ack`) cae drásticamente frente al tráfico de temporada alta, acumulando los **15,000 mensajes** en RabbitMQ.

### Hipótesis 2 (Probabilidad: Media-Alta | Impacto: Alto) — Desincronización de versión entre API y Worker (o falla del Worker en el nuevo campo)
* **Mecanismo:** La API desplegada empezó a publicar eventos `reserva.creada` con un nuevo payload o el Worker se reinició con una versión incompatible (o quedó detenido/crash-looping tras el despliegue), mientras la base de datos sufre contención por el pico de tráfico de viernes por la noche.
* **Cómo explica los síntomas:** Si el Worker falla al procesar y hace `nack(..., requeue: true)` en bucle, RabbitMQ reencola los mensajes indefinidamente (explicando el crecimiento acelerado a 15,000 mensajes) y satura CPU/conexiones en PostgreSQL, degradando por arrastre la latencia de `POST /reservaciones`.

### Hipótesis 3 (Probabilidad: Media | Impacto: Alto) — Publicación síncrona en RabbitMQ bloqueando la transacción HTTP por backpressure
* **Mecanismo:** El aumento de tráfico de viernes por la noche combinado con 15,000 mensajes sin consumir en RabbitMQ alcanzó el umbral de memoria (*memory high watermark*) del broker, activando control de flujo (*flow control*) sobre los publicadores.
* **Cómo explica los síntomas:** Como `ReservacionesService.create()` espera el `await this.rabbitmq.publish(...)` antes de responder al cliente HTTP, cada petición queda esperando a que RabbitMQ acepte el mensaje, elevando el p95 a 4 s y provocando *timeouts* (`500`).

---

## 2. Plan de Diagnóstico (Estabilizar Primero, Diagnosticar Después)

### Paso 1: Triaje rápido en Logs Estructurados (0–3 minutos)
Filtrar los logs JSON de la API por `statusCode: 500` y agrupar por `requestId` para identificar la causa exacta del error sin adivinar:
* Buscar errores de Prisma/PostgreSQL:
  * `P2024` (agotamiento del pool de conexiones).
  * `40P01` / `55P03` (*deadlock* o *lock timeout* en `reservaciones` / `paquetes`).
  * `P2022` / `42703` (*column does not exist* — desajuste entre código y migración).
* Revisar los logs del contenedor/servicio `worker` para verificar si está consumiendo mensajes o lanzando excepciones en bucle.

### Paso 2: Inspección en PostgreSQL (3–6 minutos)
Ejecutar consultas de diagnóstico de solo lectura para confirmar bloqueos activos y saturación de conexiones:

```sql
-- 1. Verificar sesiones bloqueadas y qué consulta las está reteniendo
SELECT
  blocked.pid AS blocked_pid,
  blocked.query AS blocked_query,
  blocking.pid AS blocking_pid,
  blocking.query AS blocking_query,
  now() - blocked.query_start AS wait_duration
FROM pg_stat_activity blocked
JOIN pg_locks blocked_locks ON blocked.pid = blocked_locks.pid AND NOT blocked_locks.granted
JOIN pg_locks blocking_locks ON blocked_locks.locktype = blocking_locks.locktype
  AND blocking_locks.relation = blocked_locks.relation
  AND blocking_locks.pid != blocked_locks.pid
JOIN pg_stat_activity blocking ON blocking.pid = blocking_locks.pid;

-- 2. Revisar uso del pool de conexiones por estado (active vs idle in transaction)
SELECT state, count(*) FROM pg_stat_activity GROUP BY state;
```

### Paso 3: Inspección en RabbitMQ y Métricas de Sistema (6–10 minutos)
* **RabbitMQ Management / CLI (`rabbitmqctl list_queues name messages consumers message_stats`):**
  * Confirmar cuántos consumidores (`consumers`) están conectados a `reserva.creada` (si es `0`, el worker está caído).
  * Comparar tasa de entrada (*publish rate*) vs. tasa de salida (*deliver/ack rate*) y verificar si hay alerta de memoria/disco (*flow control*).
* **Métricas de infraestructura (Grafana / Prometheus):**
  * Revisar CPU/IOPS de PostgreSQL, conexiones activas contra `max_connections` y latencia desglosada entre tiempo de BD vs. tiempo de aplicación.

---

## 3. Mitigación Inmediata y Solución de Fondo

### Mitigación Inmediata (Objetivo: restaurar el servicio en < 5 minutos)
1. **Si PostgreSQL muestra una consulta o migración bloqueando `reservaciones` (`ALTER TABLE` colgado):**
   * Terminar la sesión bloqueante de forma controlada con `SELECT pg_cancel_backend(<blocking_pid>);` (o `pg_terminate_backend` si no responde) para liberar de inmediato la fila/tabla y destrabar las reservaciones en curso.
   * **Riesgo:** La migración interrumpida quedará marcada como fallida en `_prisma_migrations` y deberá resolverse antes del próximo despliegue.
2. **Rollback de la aplicación al artefacto anterior (`tag: <sha_anterior>`):**
   * Si el 12% de errores `500` proviene de un bug o desajuste de esquema en el despliegue de hace una hora (y la columna agregada es nullable o no rompe el código previo), revertir inmediatamente la API y el Worker a la imagen Docker estable anterior.
   * **Riesgo:** Si la migración ya eliminó o alteró una columna usada por la versión anterior, el rollback fallará; por eso se verifica primero la compatibilidad hacia atrás del esquema.
3. **Drenado seguro de la cola en RabbitMQ:**
   * Una vez estabilizada la base de datos, escalar temporalmente el **Worker** a 3–5 réplicas (`docker compose up -d --scale worker=4`) aprovechando que el consumo es **idempotente** (`notificaciones_procesadas.event_id`), para vaciar los 15,000 mensajes acumulados en pocos minutos sin duplicar notificaciones.
   * **Riesgo:** Incremento temporal de conexiones simultáneas hacia PostgreSQL; debe vigilarse que `replicas_worker * pool_size` no supere `max_connections`.

### Solución de Fondo (Post-Mortem)
1. **Política de migraciones *Zero-Downtime* (Expand & Contract):**
   * Prohibir `ALTER TABLE` bloqueantes o reescrituras de tabla en horario pico (viernes tarde/noche). Toda columna nueva debe crearse inicialmente como `NULL` (operación instantánea de metadatos en PostgreSQL 11+) y poblarse por lotes fuera de hora pico.
2. **Desacoplar el *Outbox* de notificaciones de la respuesta HTTP:**
   * Implementar el patrón **Transactional Outbox** (guardar el evento en una tabla `outbox` dentro de la misma transacción de la reserva y publicarlo a RabbitMQ de forma asíncrona) para que una saturación en RabbitMQ nunca degrade la latencia de `POST /reservaciones`.
3. **Configurar *timeouts* explícitos y *Dead Letter Queue* (DLQ):**
   * Establecer `lock_timeout = '2s'` y `statement_timeout = '5s'` en PostgreSQL para fallar rápido antes de agotar todo el pool de conexiones, y configurar una cola `reserva.creada.dlq` en RabbitMQ para evitar reencolamientos infinitos ante mensajes malformados.

---

## 4. Alerta Preventiva en Grafana

* **Nombre de la alerta:** `Alta Latencia y Tasa de Errores en Reservaciones / Acumulación en Cola`
* **Métricas y umbrales (condición compuesta o individual de severidad `CRITICAL`):**
  1. **Latencia API:** `histogram_quantile(0.95, rate(http_request_duration_seconds_bucket{route="/reservaciones",method="POST"}[5m])) > 1.0` (p95 mayor a **1 segundo**, cuando la línea base es 300 ms).
  2. **Tasa de errores 5xx:** `rate(http_requests_total{route="/reservaciones",status=~"5.."}[5m]) / rate(http_requests_total{route="/reservaciones"}[5m]) > 0.02` (más del **2%** de errores 500).
  3. **Backlog de RabbitMQ:** `rabbitmq_queue_messages{queue="reserva.creada"} > 500` durante **5 minutos** consecutivos.
* **Ventana de evaluación:** Evaluación cada **1 minuto** sobre una ventana deslizante de **5 minutos** (`for: 5m` para evitar falsos positivos por picos momentáneos de 10 segundos, excepto 5xx > 5% que dispara en `2m`).
* **A quién notifica:**
  * Canal de Slack `#alertas-produccion-viajes` + incidente automático en **PagerDuty / Opsgenie** dirigido al **Ingeniero On-Call de Backend/SRE** y notificación informativa al **Tech Lead** del despliegue reciente.

---

## 5. Comunicación del Incidente

### Mensaje para el Área de Ventas (Canal `#ventas-soporte` — Lenguaje no técnico)
> **Aviso de estado del sistema de reservaciones (19:45 hrs):**
> Equipo, detectamos una intermitencia que está provocando lentitud y algunos errores al confirmar nuevas reservaciones. Nuestro equipo técnico ya identificó la causa y está aplicando una corrección para estabilizar la plataforma en los próximos **10 a 15 minutos**.
> **Qué hacer mientras tanto:** Si una reservación marca error, espera 1 minuto y verifica en *"Reservaciones"* antes de reintentar para evitar duplicados; los cupos están protegidos y no se perderá ninguna venta confirmada. Les avisamos por este canal en cuanto quede 100% normalizado.

### Mensaje para el Equipo Técnico (Canal `#inc-2026-reservaciones` — Lenguaje técnico)
> **[INC-SEV1] Degradación en `POST /reservaciones` tras deploy de esquema (18:30 hrs)**
> * **Impacto actual:** ~12% respuestas `500` (`P2024` / lock contention), latencia p95 en `4.0s` (base `300ms`), backlog de `15k` mensajes en `reserva.creada`.
> * **Causa probable:** Contención de locks / saturación de pool en PostgreSQL asociada a la migración reciente sobre `reservaciones` bajo carga de temporada alta.
> * **Acciones en curso:**
>   1. `@oncall-db` revisando `pg_stat_activity` / `pg_locks` para liberar bloqueos activos en `reservaciones`.
>   2. `@oncall-backend` preparando rollback de imagen API/Worker al tag estable previo (`sha-previo`) y verificando logs por `requestId`.
>   3. Una vez estabilizada la BD, escalaremos `worker` a 4 réplicas para drenar la cola idempotente.
> * **Próxima actualización:** En 10 minutos o al completar mitigación.