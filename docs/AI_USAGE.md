# Bitácora de Uso de Inteligencia Artificial (`AI_USAGE.md`)

Este documento registra de forma transparente y crítica cómo se emplearon herramientas de Inteligencia Artificial durante el desarrollo del **Sistema de Reservaciones de Paquetes de Viaje (Viajes Lili)**, incluyendo los prompts clave, los métodos de validación aplicados, los errores reales detectados en las sugerencias de la IA y los criterios sobre qué tareas se delegaron y cuáles se mantuvieron bajo control humano directo.

---

## 1. Herramientas Utilizadas y Propósito

* **Gemini (Asistente principal en navegador):**
  * **Análisis previo y planificación:** Solicité primero una revisión integral de los prerrequisitos del sistema y la generación de un plan de ejecución ordenado por fases (Diseño → Backend → Frontend → DevOps/CI → Documentación) para abordar el proyecto con método antes de escribir código.
  * **Guía técnica de infraestructura y conectividad:** Consultas sobre orquestación con Docker Compose, resolución de redes internas entre contenedores (`postgres`, `redis`, `rabbitmq`), healthchecks, configuración de Prisma y diagnóstico de errores en tiempo de ejecución.
  * **Generación asistida de pruebas y documentación:** Creación de casos de prueba unitarios (Jest y Vitest/React Testing Library) bajo reglas estrictas de estilo (patrón AAA sin lógica dentro de `it` y una sola aserción por bloque) y redacción de archivos `README.md`, `DESPLIEGUE.md`, `INCIDENTE.md` y `AI_USAGE.md` a partir de mis ideas, estructura y revisión manual.

---

## 2. Prompts Clave, Contexto y Resumen de Resultados

### Fase 0: Análisis de Prerrequisitos y Plan de Ejecución
* **Contexto:** Antes de iniciar la codificación, necesitaba asegurar que el entorno local (Windows con Docker Desktop + WSL 2) estuviera listo y estructurar el desarrollo de forma incremental.
* **Prompt clave:** *"Analiza todos los prerrequisitos técnicos de la prueba y genera un plan de trabajo ordenado paso a paso, desde diseño y base de datos hasta contenedores y pruebas, para construir el proyecto de manera ordenada y sin bloqueos."*
* **Resumen de la respuesta obtenida:** Se obtuvo una hoja de ruta dividida en 6 bloques secuenciales con dependencias claras (definición de esquema y migraciones antes de servicios, contratos API antes de frontend y pruebas antes de CI), permitiendo avanzar con commits incrementales y verificables.

### Fase 1: Formalización del Diseño del Sistema (`docs/DISENO.md`)
* **Contexto:** Una vez definidas por mi cuenta las entidades principales (`usuarios`, `paquetes`, `reservaciones`), sus campos clave, las relaciones 1:N y la estrategia de bloqueo pesimista para evitar sobreventa, utilicé la IA para estructurar el documento técnico, generar la sintaxis de los diagramas Mermaid y complementar restricciones e índices faltantes.
* **Prompt clave:** *"A partir de estas entidades (usuarios, paquetes, reservaciones), sus campos y relaciones base, y usando bloqueo pesimista (SELECT ... FOR UPDATE) con caché en Redis y RabbitMQ, genera los diagramas Mermaid (componentes, ER y secuencia) y completa los índices, restricciones CHECK y tablas auxiliares necesarias para idempotencia."*
* **Resumen de la respuesta obtenida:** Tradujo el modelo base a sintaxis Mermaid válida y añadió elementos técnicos complementarios como la tabla `notificaciones_procesadas` (con restricción `UNIQUE(event_id)` para garantizar idempotencia en el worker), índices de búsqueda por destino/fechas y restricciones `CHECK` en precios y cupos.

### Fase 2: Implementación del Backend, Concurrencia y Worker
* **Contexto:** Desarrollo de los módulos core de negocio (`Paquetes` y `Reservaciones`) con control de concurrencia y mensajería asíncrona.
* **Prompt clave:** *"Implementa los módulos de Paquetes y Reservaciones en NestJS con Prisma, usando bloqueo pesimista (SELECT ... FOR UPDATE) para evitar sobreventa, caché en Redis con invalidación y un worker idempotente en RabbitMQ."*
* **Resumen de la respuesta obtenida:** Produjo la estructura modular en NestJS con transacciones Prisma (`$transaction` + `$queryRaw` / `$executeRaw`), servicio de caché con invalidación por patrón y un worker independiente conectado por AMQP con tabla de control de eventos procesados.

### Fase 3: Pruebas Unitarias y Refactorización Estricta
* **Contexto:** Estandarización de las pruebas unitarias de backend y frontend para garantizar legibilidad, aislamiento y cumplimiento de cobertura mínima (>60%).
* **Prompt clave:** *"Refactoriza todas las pruebas unitarias de backend y frontend para que no exista ninguna lógica dentro de los bloques `it` (moviendo toda preparación y ejecución a `beforeEach`) y haya exactamente una aserción (`expect`) por cada `it`."*
* **Resumen de la respuesta obtenida:** Reestructuró las 4 suites (`auth.service.spec.ts`, `paquetes.service.spec.ts`, `reservaciones.service.spec.ts` y `App.test.tsx`) aplicando el patrón AAA estricto y cubriendo casos de éxito, error de validación, rechazo `409` por cupo insuficiente y bloqueo `403` entre clientes.

### Fase 4: Contenedores Multi-Stage, Docker Compose y CI/CD
* **Contexto:** Empaquetado seguro de servicios y automatización de validaciones en GitHub Actions.
* **Prompt clave:** *"Genera Dockerfiles multi-stage ligeros y con usuario no-root para el backend (NestJS/Prisma) y el frontend (Vite/Nginx), junto con un docker-compose.yml con healthchecks y un workflow de GitHub Actions."*
* **Resumen de la respuesta obtenida:** Entregó los `Dockerfile` con separación de etapas de compilación y ejecución sin privilegios `root`, el archivo `docker-compose.yml` con dependencias `service_healthy` y el pipeline `.github/workflows/ci.yml`.

---

## 3. Qué se Validó y Cómo

1. **Diseño (`docs/DISENO.md`):** Revisión manual de que los 3 diagramas Mermaid coincidieran exactamente con las entidades del dominio (`usuarios`, `paquetes`, `reservaciones`, `notificaciones_procesadas`), verificación de restricciones (`CHECK` en cupos y precios) y renderizado visual en VS Code. Además, se verificó que los campos y relaciones fueran los adecuados.
2. **Backend y Concurrencia:**
   * Ejecución de `npm run test:cov` con Jest verificando cobertura superior al 60% y comportamiento real de los casos borde (`409 Conflict` sin cupo, devolución de cupo al cancelar y `403 Forbidden` ante acceso cruzado entre clientes).
   * Revisión manual de la consulta SQL cruda (`$queryRaw`) para confirmar el cast explícito `::uuid` en PostgreSQL y evitar errores de tipos en tiempo de ejecución.
   * Pruebas manuales end-to-end mediante Swagger (`/docs` con botón `Authorize`) y la interfaz web probando todos los roles (`ADMIN`, `AGENTE`, `CLIENTE`).
3. **Infraestructura y CI/CD:**
   * Ejecución completa de `docker compose up --build` verificando orden de arranque, logs de cada servicio (`docker compose logs`, `docker inspect`), estado `healthy` de todos los contenedores y ausencia de procesos como `root`.
   * Ejecución real del workflow en GitHub Actions validando lint, pruebas, build y construcción de imágenes Docker.
4. **Frontend y Experiencia de Usuario (UX):**
   * Ejecución de pruebas de componentes con Vitest y React Testing Library (`npm test`) validando formularios con React Hook Form + Zod, renderizado del catálogo paginado y alertas ante errores `409 Conflict` (cupo insuficiente).
   * Verificación manual de flujos completos en navegador para los tres roles (`ADMIN`, `AGENTE`, `CLIENTE`), comprobando rutas protegidas, redirección inmediata al eliminar el token de `localStorage`, filtros con etiquetas claras, bloqueo de precios negativos y diseño responsivo en escritorio y móvil.
---

## 4. Errores Detectados en las Sugerencias de la IA y Cómo se Corrigieron

1. **Versión incompatible de Prisma (`Prisma 8` vs `Prisma 6`):**
   * *Qué propuso la IA:* Sugirió ejecutar `npm install -D prisma` sin fijar versión, lo que instaló Prisma 8 (donde se modificó/deprecó el flujo tradicional de `prisma migrate dev`).
   * *Cómo se detectó y corrigió:* Al correr el comando en terminal, el CLI arrojó un error sobre el cambio de flujo; se fijó explícitamente `prisma@^6` y `@prisma/client@^6` en `backend/package.json` para garantizar migraciones deterministas compatibles con `prisma migrate deploy` en Docker.

2. **Fallo al ejecutar `seed.ts` en producción dentro de Docker (`db-init`):**
   * *Qué propuso la IA:* Configuró el seed apuntando a `ts-node prisma/seed.ts` dentro de una imagen de producción multi-stage que no incluía dependencias de desarrollo ni `tsconfig.json`.
   * *Cómo se detectó y corrigió:* Al levantar `docker compose up --build`, el contenedor `db-init` falló con `TypeError: Unknown file extension ".ts" for /app/prisma/seed.ts`. Se corrigió incluyendo `prisma/**/*` en la compilación TypeScript y configurando `"prisma": { "seed": "node dist/prisma/seed.js" }` en `package.json`.

3. **Error `500` por integridad referencial al eliminar paquetes con historial:**
   * *Qué propuso la IA:* Inicialmente, `PaquetesService.remove()` solo verificaba que no hubiera reservaciones activas (`estadoPago !== 'CANCELADA'`).
   * *Cómo se detectó y corrigió:* Al probar desde la interfaz web con rol `ADMIN` la eliminación de un paquete que tenía reservaciones canceladas previas, PostgreSQL rechazó el `DELETE` por restricción de llave foránea (`P2003`) devolviendo HTTP `500`. Se corrigió contando **todas** las reservaciones vinculadas (`where: { paqueteId: id }`) y retornando un `400 Bad Request` descriptivo.

4. **Healthchecks `unhealthy` y condición de carrera en Docker Compose:**
   * *Qué propuso la IA:* Usó `http://localhost:3000/health` en el healthcheck del API y un chequeo síncrono en `RabbitmqService` solo durante `onModuleInit()`.
   * *Cómo se detectó y corrigió:* Inspeccionando el contenedor con `docker inspect --format "{{json .State.Health }}" viajes_api`, se observó que `wget` fallaba por resolución IPv6 (`::1`) de `localhost` en Alpine y por una condición de carrera inicial con RabbitMQ (`503`). Se corrigió usando `http://127.0.0.1:3000/health` y agregando reconexión perezosa en `RabbitmqService.isHealthy()`.

5. **Desajuste de versiones de Node.js y firmas en pruebas unitarias:**
   * *Qué propuso la IA:* Configuró `node-version: '20'` en GitHub Actions (provocando error ESM en `@nestjs/testing` e `undici` en Vitest) y generó mocks con firmas desactualizadas (`sign` en lugar de `signAsync`).
   * *Cómo se detectó y corrigió:* A partir de los logs de GitHub Actions y Jest, se actualizó el runner de CI a Node 24/22 y se alinearon los mocks con las firmas reales de los servicios.

---

## 5. Qué Partes Decidí No Delegar a la IA y Por Qué

* **Definición del dominio, arquitectura y reglas de negocio:** No delegué a la IA el modelado conceptual de las entidades principales, sus atributos y relaciones base, ni las decisiones críticas de arquitectura: la estrategia de concurrencia (`SELECT ... FOR UPDATE`), la matriz de permisos por rol (RBAC) y la política de integridad referencial. Aunque usé la IA como apoyo para diagramar en Mermaid y sugerir índices o tablas auxiliares, la estructura del dominio y las reglas que garantizan la integridad frente a condiciones de carrera y accesos no autorizados fueron definidas por mí y validadas línea por línea.
* **Criterios de experiencia de usuario (UX) y calidad:** Tampoco delegué la definición de flujos de usuario ni la validación final de comportamiento (como etiquetas claras en filtros, bloqueo de valores negativos en precios, redirección inmediata al invalidar sesión en `localStorage` y validación de que reducir `cupoTotal` nunca quede por debajo de lugares ya reservados).
* **Control de calidad y pruebas manuales:** Aunque delegué la generación inicial de código de pruebas unitarias y plantillas de documentación bajo mis lineamientos, toda ejecución, depuración de casos borde y verificación funcional en navegador y Swagger fue realizada directamente por mí.

---

## 6. Idea para Automatizar Procesos del Equipo con IA

Implementaría un **bot de revisión previa de Pull Requests (PR Review Assistant) integrado en GitHub Actions** que se ejecute automáticamente antes de la revisión humana:
1. Analizaría el `diff` de cada PR buscando **regresiones de seguridad y datos** (endpoints nuevos sin guardias RBAC, DTOs sin validaciones, migraciones SQL bloqueantes en tablas críticas o consultas sin paginación).
2. Verificaría que todo cambio en servicios de dominio incluya **pruebas unitarias asociadas** siguiendo las convenciones del equipo (patrón AAA y cobertura mínima).
3. Publicaría un comentario estructurado en el PR con hallazgos accionables y un resumen del impacto funcional para acelerar la revisión del equipo técnico sin sustituir la aprobación humana.