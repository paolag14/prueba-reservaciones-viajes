# Sistema de Reservaciones de Paquetes de Viaje — Viajes Lili (VL Group)

Aplicación FullStack para la gestión de paquetes turísticos y reservaciones con control de cupo concurrente sin sobreventa, caché en Redis, mensajería asíncrona idempotente en RabbitMQ y control de acceso basado en roles (RBAC).

![Inicio de Sesión](docs\images\pagina-login.png)

![Paquetes](docs\images\pagina-inicial.png)

![Reservaciones](docs\images\pagina-reservaciones.png)

![Nueva Reservacion](docs\images\pagina-nueva-reservacion.png)

---

## Tabla de Contenidos
1. [Descripción del Sistema](#descripción-del-sistema)
2. [Arquitectura y Stack Tecnológico](#arquitectura-y-stack-tecnológico)
3. [Estructura del Repositorio](#estructura-del-repositorio)
4. [Requisitos Previos](#requisitos-previos)
5. [Instalación y Ejecución (Windows WSL 2 y Linux)](#instalación-y-ejecución-windows-wsl-2-y-linux)
6. [Credenciales de Prueba (Seed)](#credenciales-de-prueba-seed)
7. [Endpoints Principales y Documentación API](#endpoints-principales-y-documentación-api)
8. [Pruebas Unitarias y Cobertura (Coverage)](#pruebas-unitarias-y-cobertura-coverage)
9. [Alcance No Implementado (Opcionales) y Mejoras Futuras](#alcance-no-implementado-opcionales-y-mejoras-futuras)

---

## Descripción del Sistema

La plataforma permite administrar el ciclo de vida de paquetes turísticos y reservaciones bajo tres perfiles operativos:
* **Administrador (`ADMIN`):** Crea, edita y elimina paquetes turísticos (validando integridad referencial), y consulta todas las reservaciones del sistema.
* **Agente de Ventas (`AGENTE`):** Consulta paquetes, crea reservaciones asignadas a clientes, consulta todas las reservaciones y actualiza su estado de pago (`PENDIENTE`, `PAGADA`, `CANCELADA`). Al cancelar una reservación, el sistema devuelve automáticamente el cupo al paquete.
* **Cliente (`CLIENTE`):** Explora paquetes con filtros dinámicos (destino, rango de fechas y precio máximo) y paginación, crea sus propias reservaciones calculando el total en tiempo real y consulta únicamente su historial propio.

### Garantías Técnicas Clave
* **Cero sobreventa bajo concurrencia:** La creación de reservaciones bloquea la fila del paquete dentro de una transacción ACID mediante bloqueo pesimista (`SELECT ... FOR UPDATE`), validando y descontando `cupo_disponible` de forma atómica.
* **Caché con invalidación activa:** `GET /paquetes` almacena los listados filtrados en Redis (TTL de 60 s) e invalida automáticamente el patrón `paquetes:list:*` cuando se crea, edita, elimina o reserva un paquete.
* **Procesamiento asíncrono idempotente:** Al confirmar una reservación, la API publica el evento `reserva.creada` (con un `eventId` UUID v4) en RabbitMQ. Un *worker* independiente consume el mensaje y registra la notificación en `notificaciones_procesadas` evitando duplicados mediante restricción `UNIQUE(event_id)`.

---

## Arquitectura y Stack Tecnológico

| Capa | Tecnologías |
| :--- | :--- |
| **Frontend** | React 18+, TypeScript, Vite, Zustand (estado global persistido), Tailwind CSS, React Hook Form + Zod, Axios, React Router DOM, Lucide React |
| **Backend API & Worker** | Node.js 20+, NestJS, TypeScript, Prisma ORM (migraciones deterministas), Passport JWT, `bcrypt`, `class-validator`, `@nestjs/throttler`, Swagger/OpenAPI |
| **Base de Datos y Mensajería** | PostgreSQL 15, Redis 7, RabbitMQ 3 (AMQP) |
| **Pruebas** | Jest (Backend con reporte de cobertura), Vitest + React Testing Library + JSDOM (Frontend) |
| **DevOps y CI/CD** | Docker (imágenes multi-stage con usuarios no-root `node` y `nginx-unprivileged`), Docker Compose con *healthchecks*, GitHub Actions |

---

## Estructura del Repositorio

```text
.
├── .github/workflows/ci.yml   # Pipeline CI (lint, pruebas, build y validación Docker)
├── backend/                   # API REST NestJS + Worker RabbitMQ + Prisma
│   ├── prisma/                # Esquema, migraciones SQL y script de seed
│   ├── src/                   # Módulos (auth, paquetes, reservaciones, health, redis, rabbitmq)
│   └── Dockerfile             # Multi-stage build (usuario no-root: node)
├── frontend/                  # Aplicación SPA React + Vite + Tailwind + Zustand
│   ├── src/                   # Páginas, rutas protegidas por rol, stores y pruebas
│   ├── nginx.conf             # Configuración SPA para Nginx
│   └── Dockerfile             # Multi-stage build (nginx-unprivileged)
├── docs/
│   ├── DISENO.md              # Arquitectura Mermaid, modelo ER, secuencia y decisiones
│   ├── DESPLIEGUE.md          # Estrategia de despliegue (Railway/AWS), ambientes y rollback
│   └── INCIDENTE.md           # Diagnóstico de incidente en producción y plan de acción
├── AI_USAGE.md                # Bitácora crítica del uso de IA durante el desarrollo
├── docker-compose.yml         # Orquestación completa (BD, Redis, RabbitMQ, migraciones, API, Worker, Front)
├── .env.example               # Plantilla de variables de entorno documentadas
├── .gitattributes             # Normalización de finales de línea LF (compatibilidad Windows/Linux)
└── README.md                  # Documentación principal del proyecto
```

---

## Requisitos Previos

* **Git**
* **Docker** y **Docker Compose v2+**
  * **En Windows:** Docker Desktop configurado con el backend **WSL 2** activado (*Settings -> General -> Use the WSL 2 based engine*).
  * **En Linux:** Docker Engine + plugin `docker-compose-plugin`.

---

## Instalación y Ejecución (Windows WSL 2 y Linux)

El proyecto está configurado para levantarse con un solo comando sin scripts exclusivos de Bash, ejecutando automáticamente las migraciones de Prisma y la carga de datos iniciales (`seed`).

### 1. Clonar el repositorio y configurar variables de entorno

**En Windows (PowerShell o terminal WSL 2):**
```powershell
git clone [https://github.com/paolaegomez/prueba-reservaciones-viajes.git](https://github.com/paolaegomez/prueba-reservaciones-viajes.git)
cd prueba-reservaciones-viajes
Copy-Item .env.example .env
```

**En Linux (Bash):**
```bash
git clone [https://github.com/paolaegomez/prueba-reservaciones-viajes.git](https://github.com/paolaegomez/prueba-reservaciones-viajes.git)
cd prueba-reservaciones-viajes
cp .env.example .env
```

> **Nota sobre finales de línea en Windows:** El archivo `.gitattributes` fuerza finales de línea `LF` en archivos de código y configuración para evitar conflictos entre Windows y contenedores Linux.

### 2. Levantar todo el ecosistema con Docker Compose

```bash
docker compose up --build
```
*(Si deseas ejecutarlo en segundo plano, agrega `-d`: `docker compose up -d --build`).*

**Secuencia automática de arranque:**
1. Inician `viajes_postgres`, `viajes_redis` y `viajes_rabbitmq` hasta reportar estado `healthy`.
2. El contenedor `viajes_db_init` ejecuta `npx prisma migrate deploy` y `npx prisma db seed`.
3. Arrancan `viajes_api` (puerto `3000`), `viajes_worker` (consumidor AMQP) y `viajes_frontend` (puerto `5173`).

### 3. URLs de Acceso Local

| Servicio | URL | Descripción |
| :--- | :--- | :--- |
| **Aplicación Web (Frontend)** | `http://localhost:5173` | Interfaz principal de usuarios |
| **Documentación API (Swagger)** | `http://localhost:3000/docs` | Especificación OpenAPI interactiva con soporte Bearer JWT |
| **Healthcheck del Sistema** | `http://localhost:3000/health` | Estado en tiempo real de PostgreSQL, Redis y RabbitMQ |
| **RabbitMQ Management** | `http://localhost:15672` | Panel de colas (`guest` / `guest`) |

### 4. Detener los servicios

```bash
docker compose down
```
*(Para borrar también el volumen persistente de PostgreSQL y reiniciar desde cero: `docker compose down -v`).*

---

## Credenciales de Prueba (Seed)

> **Aviso de Seguridad:** Las siguientes cuentas son **datos ficticios generados únicamente para pruebas locales** mediante `prisma/seed.ts`. No corresponden a usuarios reales ni deben emplearse en producción.

| Rol | Correo Electrónico | Contraseña | Permisos Principales |
| :--- | :--- | :--- | :--- |
| **ADMIN** | `admin@viajeslili.com` | `Password123!` | Crear, editar y eliminar paquetes; ver todas las reservaciones |
| **AGENTE** | `agente@viajeslili.com` | `Password123!` | Crear reservas a nombre de clientes; cambiar estado (`PENDIENTE` / `PAGADA` / `CANCELADA`) |
| **CLIENTE** | `cliente@viajeslili.com` | `Password123!` | Consultar paquetes, crear sus reservas y ver únicamente las propias |
| **CLIENTE 2** | `cliente2@viajeslili.com` | `Password123!` | Cuenta secundaria para validar aislamiento de datos (`403 Forbidden`) |

---

## Endpoints Principales y Documentación API

La documentación completa de esquemas, códigos de respuesta y pruebas interactivas está disponible en **`http://localhost:3000/docs`** (haz clic en **Authorize** e ingresa el `access_token` devuelto por `/auth/login`).

| Método | Ruta | Roles Permitidos | Descripción |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/login` | Público (Rate-limited) | Autentica credenciales y emite JWT |
| `GET` | `/health` | Público | Verifica conexión a PostgreSQL, Redis y RabbitMQ |
| `GET` | `/paquetes` | Autenticado | Lista paquetes con filtros (`destino`, `fechaDesde`, `fechaHasta`, `precioMax`) y paginación (cacheado en Redis) |
| `GET` | `/paquetes/:id` | Autenticado | Obtiene el detalle de un paquete |
| `POST` | `/paquetes` | `ADMIN` | Crea un nuevo paquete e invalida caché |
| `PATCH` | `/paquetes/:id` | `ADMIN` | Actualiza un paquete e invalida caché |
| `DELETE` | `/paquetes/:id` | `ADMIN` | Elimina un paquete sin historial de reservas e invalida caché |
| `POST` | `/reservaciones` | `CLIENTE`, `AGENTE` | Crea reservación con bloqueo `FOR UPDATE` y publica `reserva.creada` |
| `GET` | `/reservaciones` | `CLIENTE` (propias), `AGENTE`, `ADMIN` | Lista reservaciones según permisos de rol |
| `GET` | `/reservaciones/:id` | Propietario, `AGENTE`, `ADMIN` | Detalle de reservación (`403` si pertenece a otro cliente) |
| `PATCH` | `/reservaciones/:id/estado` | `AGENTE`, `ADMIN` | Cambia estado de pago y devuelve cupo si se cancela |

---

## Pruebas Unitarias y Cobertura (Coverage)

### Ejecutar pruebas y reporte de cobertura del Backend (Jest)
```bash
cd backend
npm install
npm run test:cov
```
* **Resultado:** Todas las suites de dominio (`AuthService`, `PaquetesService`, `ReservacionesService`) pasan al 100%, superando ampliamente el umbral mínimo requerido del **60%** de cobertura (incluyendo validación de rechazo `409 Conflict` por cupo insuficiente, bloqueo `403` entre clientes y devolución de cupo al cancelar).

> **Evidencia de cobertura (Backend):**
> ![Cobertura Backend](docs\images\coverage-backend.png)

### Ejecutar pruebas unitarias del Frontend (Vitest + React Testing Library)
```bash
cd frontend
npm install
npm test
```
* **Resultado:** Validación de formularios con React Hook Form + Zod (`LoginPage`), renderizado del catálogo paginado (`PaquetesPage`) y manejo de errores `409 Conflict` (`CreateReservacionPage`).

> **Evidencia de pruebas (Frontend):**
> ![Pruebas Frontend](docs\images\coverage-frontend.png)

---

## Alcance No Implementado (Opcionales) y Mejoras Futuras

En cumplimiento con el alcance priorizado de la prueba, **no se implementaron los puntos marcados como opcionales** en el enunciado:
1. **Servicio gRPC para consulta de disponibilidad:** Actualmente el *worker* y la API consultan directamente PostgreSQL; para desacoplar microservicios en el futuro se expondría un servidor `@nestjs/microservices` con protocolo `.proto` para consultas internas de baja latencia.
2. **Trazabilidad distribuida con OpenTelemetry (Jaeger / Grafana Tempo):** Actualmente la observabilidad cuenta con logs estructurados JSON correlacionados por `requestId` y `/health`; en producción se instrumentaría `@opentelemetry/sdk-node` para propagar el contexto W3C Traceparent desde la petición HTTP hasta el consumidor de RabbitMQ.
3. **Pruebas de contrato con Pact y pruebas de carga con Artillery:** Se priorizaron pruebas unitarias de dominio y de componentes UI; como siguiente paso se añadiría un script de Artillery sobre `POST /reservaciones` con 50 usuarios concurrentes para certificar en CI que el cupo nunca cae por debajo de cero.
4. **SSO con Microsoft Entra ID (OIDC) y Refresh Tokens:** El sistema utiliza autenticación local JWT con expiración controlada (`JWT_EXPIRES_IN`); en un entorno corporativo se reemplazaría el flujo de contraseña por Passport OIDC contra Microsoft Entra ID y rotación de *refresh tokens* en cookies `HttpOnly`.