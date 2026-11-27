# Diseño del Sistema — Reservaciones de Paquetes de Viaje (Viajes Lili)

## 1. Arquitectura de Componentes

El sistema sigue una arquitectura modular desacoplada mediante mensajería asíncrona para tareas secundarias (notificaciones) y caché distribuida para lecturas frecuentes.

```mermaid
flowchart LR
    subgraph Cliente ["Navegador Web"]
        FE["Frontend (React + Vite + Zustand)"]
    end

    subgraph Backend ["Servicios de Aplicación"]
        API["API REST (NestJS + TypeScript)"]
        WK["Worker de Notificaciones (NestJS Standalone)"]
    end

    subgraph Datos ["Persistencia, Caché y Mensajería"]
        PG[("PostgreSQL 15+")]
        RD[("Redis 7")]
        RMQ[("RabbitMQ 3")]
    end

    FE -- "HTTPS / JSON (JWT)" --> API
    API -- "SQL / Transacciones (Prisma)" --> PG
    API -- "Caché GET /paquetes" --> RD
    API -- "Publica evento: reserva.creada" --> RMQ
    RMQ -- "Consume cola: notificaciones_reservas" --> WK
    WK -- "Verifica/Registra idempotencia" --> PG
```

---

## 2. Modelo de Datos (Diagrama Entidad-Relación)

Se incluyen las tres entidades principales (`usuarios`, `paquetes`, `reservaciones`) más una tabla `notificaciones_procesadas` para garantizar la idempotencia estricta del worker ante reintentos o mensajes duplicados de RabbitMQ.

```mermaid
erDiagram
    USUARIOS ||--o{ RESERVACIONES : "realiza / tiene asignada"
    PAQUETES ||--o{ RESERVACIONES : "es reservado en"
    RESERVACIONES ||--o| NOTIFICACIONES_PROCESADAS : "genera"

    USUARIOS {
        uuid id PK
        varchar email UK "NOT NULL, UNIQUE"
        varchar password_hash "NOT NULL"
        varchar nombre "NOT NULL"
        varchar rol "ENUM('ADMIN','AGENTE','CLIENTE') NOT NULL"
        timestamp created_at "DEFAULT NOW()"
    }

    PAQUETES {
        uuid id PK
        varchar destino "NOT NULL, INDEX"
        text descripcion "NOT NULL"
        date fecha_inicio "NOT NULL, INDEX"
        date fecha_fin "NOT NULL"
        decimal precio "NOT NULL, CHECK (precio >= 0)"
        int cupo_total "NOT NULL, CHECK (cupo_total > 0)"
        int cupo_disponible "NOT NULL, CHECK (cupo_disponible >= 0)"
        timestamp created_at "DEFAULT NOW()"
        timestamp updated_at "NOT NULL"
    }

    RESERVACIONES {
        uuid id PK
        uuid cliente_id FK "NOT NULL, INDEX"
        uuid paquete_id FK "NOT NULL, INDEX"
        uuid creado_por_id FK "NOT NULL (cliente o agente)"
        int num_personas "NOT NULL, CHECK (num_personas > 0)"
        decimal precio_total "NOT NULL, CHECK (precio_total >= 0)"
        varchar estado_pago "ENUM('PENDIENTE','PAGADA','CANCELADA') DEFAULT 'PENDIENTE'"
        timestamp created_at "DEFAULT NOW()"
        timestamp updated_at "NOT NULL"
    }

    NOTIFICACIONES_PROCESADAS {
        uuid id PK
        varchar event_id UK "NOT NULL, UNIQUE (Idempotency Key)"
        uuid reservacion_id FK "NOT NULL"
        varchar canal "DEFAULT 'EMAIL_SIMULADO'"
        text payload "NOT NULL"
        timestamp procesado_at "DEFAULT NOW()"
    }
```

### Índices y Restricciones Clave
* **Restricción de integridad de inventario (`CHECK`):** `paquetes.cupo_disponible >= 0` actúa como última línea de defensa en base de datos para impedir cupos negativos ante cualquier anomalía.
* **Índices de consulta (`paquetes`):** Índice compuesto `(destino, fecha_inicio, precio)` para acelerar las búsquedas filtradas en `GET /paquetes`.
* **Índices de acceso por rol (`reservaciones`):** Índice en `cliente_id` para que los usuarios con rol `CLIENTE` consulten exclusivamente sus propias reservaciones en tiempo constante.
* **Unicidad de evento (`notificaciones_procesadas.event_id`):** Garantiza que, si RabbitMQ entrega dos veces el mismo mensaje (garantía *at-least-once*), la segunda inserción falle de forma controlada sin duplicar el envío/registro.

---

## 3. Flujo Principal: Crear Reservación (`POST /reservaciones`)

```mermaid
sequenceDiagram
    autonumber
    actor U as Cliente / Agente
    participant API as API NestJS
    participant PG as PostgreSQL
    participant RD as Redis
    participant RMQ as RabbitMQ
    participant WK as Worker Notificaciones

    U->>API: POST /reservaciones { paqueteId, numPersonas, clienteId? }
    API->>API: Validar JWT, Rol (RBAC) y DTO (class-validator)
    
    API->>PG: BEGIN TRANSACTION
    PG->>PG: SELECT * FROM paquetes WHERE id = :id FOR UPDATE
    alt Cupo insuficiente o paquete inexistente
        PG-->>API: ROLLBACK
        API-->>U: 409 Conflict ("Cupo insuficiente para el paquete seleccionado")
    else Cupo disponible >= numPersonas
        PG->>PG: UPDATE paquetes SET cupo_disponible = cupo_disponible - :numPersonas
        PG->>PG: INSERT INTO reservaciones (...) RETURNING *
        PG-->>API: COMMIT
        
        API->>RD: DEL paquetes:list:* (Invalidar caché de listados)
        API->>RMQ: Publish "reserva.creada" { eventId, reservacionId, clienteId, ... }
        API-->>U: 201 Created (Datos de la reservación)
    end

    RMQ-->>WK: Deliver "reserva.creada"
    WK->>PG: INSERT INTO notificaciones_procesadas (event_id, ...) ON CONFLICT DO NOTHING
    alt Registro nuevo insertado
        WK->>WK: Log JSON estructurado ("Notificación enviada al cliente")
    else event_id ya existía (duplicado)
        WK->>WK: Ignorar mensaje duplicado (Idempotencia)
    end
    WK-->>RMQ: ACK
```

---

## 4. Decisiones Técnicas

1. **Framework Backend — NestJS sobre Express puro:** NestJS impone una arquitectura modular clara (módulos, controladores, servicios, guards e interceptores) desde el inicio. Esto facilita implementar RBAC declarativo con `@Roles()`, validación estricta con `ValidationPipe`, generación automática de OpenAPI/Swagger en `/docs` y pruebas unitarias mediante inyección de dependencias.
2. **ORM y Migraciones — Prisma sobre TypeORM:** Prisma ofrece generación de tipos estáticos sincronizados con `schema.prisma`, migraciones deterministas (`prisma migrate deploy`) sin riesgo de `synchronize: true`, y soporte nativo para transacciones interactivas (`$transaction`) y consultas SQL parametrizadas (`$queryRaw`) necesarias para bloqueos a nivel de fila.
3. **Estrategia de Concurrencia (Anti-sobreventa) — Bloqueo Pesimista (`SELECT ... FOR UPDATE`):** En reservaciones de paquetes turísticos con cupo limitado (alta contención sobre un mismo registro en temporada alta), el bloqueo optimista provoca múltiples reintentos fallidos bajo concurrencia. Usar `SELECT ... FOR UPDATE` dentro de una transacción corta serializa únicamente las peticiones que compiten por el *mismo* paquete, garantizando cero sobreventa sin degradar otros paquetes.
4. **Caché e Invalidación — Cache-Aside en Redis con invalidación explícita:** Se cachean las respuestas paginadas y filtradas de `GET /paquetes` con claves deterministas (`paquetes:list:<hash_filtros>`) y un TTL corto de **60 segundos**. Además, cualquier operación de escritura que altere disponibilidad o catálogo (`POST /paquetes`, `PATCH /paquetes/:id`, `DELETE /paquetes/:id`, `POST /reservaciones` y `PATCH /reservaciones/:id/estado` al cancelar) invalida las claves `paquetes:list:*` para evitar mostrar cupos desactualizados.
5. **Mensajería Asíncrona e Idempotencia — RabbitMQ con Outbox/Idempotency Key:** La notificación al cliente no debe bloquear ni hacer fallar la respuesta HTTP de una reservación ya confirmada en base de datos. Se publica `reserva.creada` con un `eventId` (UUIDv4) único y persistencia en cola (`durable: true`). El worker aplica `INSERT ... ON CONFLICT (event_id) DO NOTHING` en PostgreSQL antes de emitir la notificación, asegurando procesamiento exactamente-una-vez efectivo (*idempotent consumer*).
6. **Observabilidad y Seguridad OWASP desde el inicio:** Se incorpora `pino` con un interceptor/middleware que asigna un `requestId` (UUID) a cada petición y lo propaga en logs JSON estructurados. Las contraseñas se almacenan con `bcrypt` (cost factor 10), el endpoint `/auth/login` tiene limitación de tasa (`@nestjs/throttler`) contra fuerza bruta, y un filtro global de excepciones oculta *stack traces* internos en producción.
7. **Frontend — Zustand + React Hook Form + Zod:** Zustand evita el *boilerplate* de Redux manteniendo dos stores ligeros y desacoplados (`useAuthStore` para sesión/rol/JWT y `useBookingStore` para filtros, paquetes y reservaciones), mientras que Zod comparte reglas de validación declarativas con mensajes claros ante errores HTTP `403` y `409`.