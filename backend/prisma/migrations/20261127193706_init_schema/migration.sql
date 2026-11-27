-- CreateEnum
CREATE TYPE "public"."Rol" AS ENUM ('ADMIN', 'AGENTE', 'CLIENTE');

-- CreateEnum
CREATE TYPE "public"."EstadoPago" AS ENUM ('PENDIENTE', 'PAGADA', 'CANCELADA');

-- CreateTable
CREATE TABLE "public"."usuarios" (
    "id" UUID NOT NULL,
    "email" VARCHAR(150) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "nombre" VARCHAR(120) NOT NULL,
    "rol" "public"."Rol" NOT NULL DEFAULT 'CLIENTE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."paquetes" (
    "id" UUID NOT NULL,
    "destino" VARCHAR(150) NOT NULL,
    "descripcion" TEXT NOT NULL,
    "fecha_inicio" DATE NOT NULL,
    "fecha_fin" DATE NOT NULL,
    "precio" DECIMAL(10,2) NOT NULL,
    "cupo_total" INTEGER NOT NULL,
    "cupo_disponible" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "paquetes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."reservaciones" (
    "id" UUID NOT NULL,
    "cliente_id" UUID NOT NULL,
    "paquete_id" UUID NOT NULL,
    "creado_por_id" UUID NOT NULL,
    "num_personas" INTEGER NOT NULL,
    "precio_total" DECIMAL(10,2) NOT NULL,
    "estado_pago" "public"."EstadoPago" NOT NULL DEFAULT 'PENDIENTE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reservaciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."notificaciones_procesadas" (
    "id" UUID NOT NULL,
    "event_id" VARCHAR(100) NOT NULL,
    "reservacion_id" UUID NOT NULL,
    "canal" VARCHAR(50) NOT NULL DEFAULT 'EMAIL_SIMULADO',
    "payload" TEXT NOT NULL,
    "procesado_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notificaciones_procesadas_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_email_key" ON "public"."usuarios"("email");

-- CreateIndex
CREATE INDEX "paquetes_destino_fecha_inicio_precio_idx" ON "public"."paquetes"("destino", "fecha_inicio", "precio");

-- CreateIndex
CREATE INDEX "reservaciones_cliente_id_idx" ON "public"."reservaciones"("cliente_id");

-- CreateIndex
CREATE INDEX "reservaciones_paquete_id_idx" ON "public"."reservaciones"("paquete_id");

-- CreateIndex
CREATE UNIQUE INDEX "notificaciones_procesadas_event_id_key" ON "public"."notificaciones_procesadas"("event_id");

-- CreateIndex
CREATE UNIQUE INDEX "notificaciones_procesadas_reservacion_id_key" ON "public"."notificaciones_procesadas"("reservacion_id");

-- AddForeignKey
ALTER TABLE "public"."reservaciones" ADD CONSTRAINT "reservaciones_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "public"."usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."reservaciones" ADD CONSTRAINT "reservaciones_creado_por_id_fkey" FOREIGN KEY ("creado_por_id") REFERENCES "public"."usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."reservaciones" ADD CONSTRAINT "reservaciones_paquete_id_fkey" FOREIGN KEY ("paquete_id") REFERENCES "public"."paquetes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."notificaciones_procesadas" ADD CONSTRAINT "notificaciones_procesadas_reservacion_id_fkey" FOREIGN KEY ("reservacion_id") REFERENCES "public"."reservaciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "paquetes" ADD CONSTRAINT "chk_cupo_disponible_no_negativo" CHECK ("cupo_disponible" >= 0);
ALTER TABLE "reservaciones" ADD CONSTRAINT "chk_num_personas_positivo" CHECK ("num_personas" > 0);