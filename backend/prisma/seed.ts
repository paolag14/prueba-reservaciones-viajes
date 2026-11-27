import { PrismaClient, Rol } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('Password123!', 10);

  // 1. Crear usuarios de prueba por rol
  const admin = await prisma.usuario.upsert({
    where: { email: 'admin@viajeslili.com' },
    update: {},
    create: {
      email: 'admin@viajeslili.com',
      passwordHash,
      nombre: 'Administrador Viajes Lili',
      rol: Rol.ADMIN,
    },
  });

  const agente = await prisma.usuario.upsert({
    where: { email: 'agente@viajeslili.com' },
    update: {},
    create: {
      email: 'agente@viajeslili.com',
      passwordHash,
      nombre: 'Laura Agente de Ventas',
      rol: Rol.AGENTE,
    },
  });

  const cliente = await prisma.usuario.upsert({
    where: { email: 'cliente@viajeslili.com' },
    update: {},
    create: {
      email: 'cliente@viajeslili.com',
      passwordHash,
      nombre: 'Carlos Cliente Demo',
      rol: Rol.CLIENTE,
    },
  });

  // Usuario cliente extra para probar el error 403 al consultar reservaciones ajenas
  await prisma.usuario.upsert({
    where: { email: 'cliente2@viajeslili.com' },
    update: {},
    create: {
      email: 'cliente2@viajeslili.com',
      passwordHash,
      nombre: 'Ana Segunda Cliente',
      rol: Rol.CLIENTE,
    },
  });

  // 2. Crear paquetes de viaje de ejemplo si no existen
  const countPaquetes = await prisma.paquete.count();
  if (countPaquetes === 0) {
    await prisma.paquete.createMany({
      data: [
        {
          destino: 'Cancún Todo Incluido',
          descripcion: '4 días y 3 noches frente al mar Caribe con vuelos redondos y traslados.',
          fechaInicio: new Date('2026-12-15'),
          fechaFin: new Date('2026-12-18'),
          precio: 12500.0,
          cupoTotal: 20,
          cupoDisponible: 20,
        },
        {
          destino: 'Puerto Vallarta Escapada',
          descripcion: '3 días y 2 noches en Zona Romántica con desayuno incluido y tour en barco.',
          fechaInicio: new Date('2026-12-10'),
          fechaFin: new Date('2026-12-12'),
          precio: 6800.0,
          cupoTotal: 15,
          cupoDisponible: 15,
        },
        {
          destino: 'Los Cabos Lujo',
          descripcion: '5 días y 4 noches en resort 5 estrellas con acceso a playa privada.',
          fechaInicio: new Date('2027-01-12'),
          fechaFin: new Date('2027-01-16'),
          precio: 18900.0,
          cupoTotal: 10,
          cupoDisponible: 10,
        },
        {
          destino: 'Oaxaca Cultural y Gastronómico',
          descripcion: '4 días recorriendo Monte Albán, Hierve el Agua y degustación de mezcal.',
          fechaInicio: new Date('2027-02-05'),
          fechaFin: new Date('2027-02-08'),
          precio: 7900.0,
          cupoTotal: 2,
          cupoDisponible: 2, // Ideal para probar el error 409 de cupo insuficiente
        },
      ],
    });
  }

  console.log('Seed completado:', {
    admin: admin.email,
    agente: agente.email,
    cliente: cliente.email,
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });