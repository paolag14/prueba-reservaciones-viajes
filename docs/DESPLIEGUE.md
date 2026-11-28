# Estrategia de Despliegue, Ambientes y Rollback

## 1. Arquitectura de Despliegue (Railway / AWS EC2 + Docker)

Para un equipo ágil como Viajes Lili, la estrategia recomendada es desplegar los contenedores mediante **Railway** (por su integración nativa con GitHub, gestión de secretos y servicios administrados de PostgreSQL, Redis y RabbitMQ) o en una instancia **AWS EC2 (Ubuntu 22.04 LTS)** ejecutando Docker Compose detrás de un proxy inverso **Nginx/Caddy** con certificados TLS automáticos (Let's Encrypt) y bases de datos administradas (Amazon RDS para PostgreSQL y ElastiCache para Redis).

### Gestión de Secretos y Variables en CI/CD
* **GitHub Secrets (cifrados):** `DATABASE_URL` (producción/QA), `JWT_SECRET`, `RABBITMQ_URL`, llaves SSH o tokens de despliegue (`RAILWAY_TOKEN` / `AWS_SECRET_ACCESS_KEY`). Nunca se imprimen en logs ni se versionan en Git.
* **Variables normales (GitHub Variables / `.env` no sensibles):** `NODE_ENV`, `PORT`, `REDIS_PORT`, `RABBITMQ_QUEUE`, `JWT_EXPIRES_IN` y `VITE_API_URL`.

---

## 2. Flujo de Ambientes y Aprobaciones

Se manejan tres ambientes aislados con promoción progresiva de artefactos (inmutabilidad de imágenes Docker etiquetadas por SHA de commit):

1. **Development (`dev`):** Se despliega automáticamente con cada *push* a la rama `develop` tras pasar los checks de CI (`lint`, pruebas unitarias y build). Usa datos sintéticos.
2. **QA / Staging (`qa`):** Se despliega al abrir o actualizar un *Pull Request* hacia `main`. Replica la topología de producción para pruebas funcionales, validación de contratos y pruebas de carga antes de liberar.
3. **Producción (`prod`):** Protegido mediante *GitHub Environments* con regla de aprobación manual obligatoria (**al menos 1 revisor Tech Lead / DevOps**) tras merge a `main`.

---

## 3. Estrategia de Rollback (Incluyendo Migraciones de Base de Datos)

Para garantizar reversiones seguras sin pérdida de datos ni caídas en temporada alta, aplicamos el patrón **Expand & Contract** para cambios de esquema:

1. **Regla de compatibilidad hacia atrás en migraciones:**
   * Nunca se eliminan ni renombran columnas directamente en un mismo despliegue.
   * Toda columna nueva se agrega inicialmente como `NULL` o con valor `DEFAULT`, permitiendo que tanto la versión `N` (nueva) como la `N-1` (anterior) operen simultáneamente sin errores.
2. **Procedimiento de Rollback ante incidente:**
   * **Paso 1 (Rollback de aplicación — menos de 2 minutos):** Si las métricas de salud (`GET /health`), latencia p95 o tasa de errores 5xx superan el umbral tras el despliegue, se revierte el servicio en Railway/EC2 apuntando a la imagen Docker estable anterior (`tag: <commit_sha_anterior>`). Gracias a la compatibilidad hacia atrás del esquema, la versión anterior vuelve a operar de inmediato sin tocar la base de datos.
   * **Paso 2 (Contención de datos si la migración causó bloqueos):** Si el fallo provino de una migración destructiva o un bloqueo largo en PostgreSQL, se cancela la sesión bloqueante (`pg_cancel_backend`), se restaura el *snapshot* automático previo al despliegue (Point-in-Time Recovery en RDS/Railway) únicamente si hubo corrupción de datos, y se aplica una migración correctiva (*forward-fix*) en lugar de ejecutar `migrate down` destructivos en caliente.