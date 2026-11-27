import { PrismaClient } from '@prisma/client';
import * as amqp from 'amqplib';
import * as dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();
const RABBITMQ_URL = process.env.RABBITMQ_URL || 'amqp://guest:guest@localhost:5672';
const QUEUE_NAME = process.env.RABBITMQ_QUEUE || 'notificaciones_reservas';

interface ReservaCreadaEvent {
  event: string;
  timestamp: string;
  data: {
    eventId: string;
    reservacionId: string;
    clienteId: string;
    clienteEmail: string;
    clienteNombre: string;
    destino: string;
    numPersonas: number;
    precioTotal: number;
  };
}

async function startWorker() {
  await prisma.$connect();
  console.log(JSON.stringify({ level: 'info', msg: 'Worker conectado a PostgreSQL' }));

  const connection = await amqp.connect(RABBITMQ_URL);
  const channel = await connection.createChannel();
  await channel.assertQueue(QUEUE_NAME, { durable: true });
  channel.prefetch(1);

  console.log(
    JSON.stringify({
      level: 'info',
      msg: `Worker escuchando eventos en cola: ${QUEUE_NAME}`,
    }),
  );

  channel.consume(QUEUE_NAME, async (msg) => {
    if (!msg) return;

    try {
      const parsed = JSON.parse(msg.content.toString()) as ReservaCreadaEvent;
      const { data } = parsed;

      if (!data?.eventId || !data?.reservacionId) {
        console.warn(JSON.stringify({ level: 'warn', msg: 'Mensaje malformado descartado' }));
        channel.ack(msg);
        return;
      }

      // Verificar si este eventId ya fue procesado antes
      const yaProcesado = await prisma.notificacionProcesada.findUnique({
        where: { eventId: data.eventId },
      });

      if (yaProcesado) {
        console.log(
          JSON.stringify({
            level: 'info',
            eventId: data.eventId,
            reservacionId: data.reservacionId,
            msg: 'Evento duplicado detectado e ignorado',
          }),
        );
        channel.ack(msg);
        return;
      }

      await prisma.notificacionProcesada.create({
        data: {
          eventId: data.eventId,
          reservacionId: data.reservacionId,
          canal: 'EMAIL_SIMULADO',
          payload: JSON.stringify(data),
        },
      });

      console.log(
        JSON.stringify({
          level: 'info',
          eventId: data.eventId,
          reservacionId: data.reservacionId,
          destinatario: data.clienteEmail,
          msg: `Notificación simulada enviada a ${data.clienteNombre} para destino ${data.destino}`,
        }),
      );

      channel.ack(msg);
    } catch (error) {
      console.error(
        JSON.stringify({
          level: 'error',
          msg: 'Error procesando evento en worker',
          error: (error as Error).message,
        }),
      );
      // Reencolar si hubo error transitorio de BD
      channel.nack(msg, false, true);
    }
  });
}

startWorker().catch((err) => {
  console.error('Fallo fatal en worker:', err);
  process.exit(1);
});