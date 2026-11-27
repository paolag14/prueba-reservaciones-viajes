import {
  Injectable,
  ConflictException,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { EstadoPago, Rol } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { PrismaService } from '../prisma/prisma.service';
import { PaquetesService } from '../paquetes/paquetes.service';
import { RabbitmqService } from '../rabbitmq/rabbitmq.service';
import { JwtUser } from '../common/decorators/current-user.decorator';
import { CreateReservacionDto, UpdateEstadoReservacionDto } from './dto/reservacion.dto';

interface LockedPaqueteRow {
  id: string;
  destino: string;
  precio: string;
  cupo_disponible: number;
}

@Injectable()
export class ReservacionesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly paquetesService: PaquetesService,
    private readonly rabbitmq: RabbitmqService,
  ) {}

  async create(dto: CreateReservacionDto, user: JwtUser) {
    let targetClienteId = user.userId;

    if (user.rol === Rol.AGENTE) {
      if (!dto.clienteId) {
        throw new BadRequestException(
          'Un agente debe especificar el clienteId al crear una reservación',
        );
      }
      const clienteExiste = await this.prisma.usuario.findUnique({
        where: { id: dto.clienteId },
      });
      if (!clienteExiste || clienteExiste.rol !== Rol.CLIENTE) {
        throw new NotFoundException('El cliente especificado no existe');
      }
      targetClienteId = dto.clienteId;
    }

    // Transacción con bloqueo pesimista (SELECT ... FOR UPDATE) para evitar sobreventa concurrente
    const reservacion = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<LockedPaqueteRow[]>`
        SELECT id, destino, precio, cupo_disponible
        FROM paquetes
        WHERE id = ${dto.paqueteId}::uuid
        FOR UPDATE
      `;

      const paquete = rows[0];
      if (!paquete) {
        throw new NotFoundException('El paquete seleccionado no existe');
      }

      if (paquete.cupo_disponible < dto.numPersonas) {
        throw new ConflictException(
          `Cupo insuficiente. Disponibles: ${paquete.cupo_disponible}, solicitados: ${dto.numPersonas}`,
        );
      }

      await tx.$executeRaw`
        UPDATE paquetes
        SET cupo_disponible = cupo_disponible - ${dto.numPersonas},
            updated_at = NOW()
        WHERE id = ${dto.paqueteId}::uuid
      `;

      const precioTotal = Number(paquete.precio) * dto.numPersonas;

      return tx.reservacion.create({
        data: {
          clienteId: targetClienteId,
          paqueteId: dto.paqueteId,
          creadoPorId: user.userId,
          numPersonas: dto.numPersonas,
          precioTotal,
          estadoPago: EstadoPago.PENDIENTE,
        },
        include: {
          paquete: { select: { destino: true, fechaInicio: true, fechaFin: true } },
          cliente: { select: { id: true, email: true, nombre: true } },
        },
      });
    });

    // Invalidar caché de paquetes para reflejar el nuevo cupo disponible
    await this.paquetesService.invalidateCache();

    // Publicar evento asíncrono reserva.creada con eventId único para idempotencia
    await this.rabbitmq.publish('reserva.creada', {
      eventId: uuidv4(),
      reservacionId: reservacion.id,
      clienteId: reservacion.clienteId,
      clienteEmail: reservacion.cliente.email,
      clienteNombre: reservacion.cliente.nombre,
      destino: reservacion.paquete.destino,
      numPersonas: reservacion.numPersonas,
      precioTotal: reservacion.precioTotal,
    });

    return reservacion;
  }

  async findAll(user: JwtUser) {
    const where = user.rol === Rol.CLIENTE ? { clienteId: user.userId } : {};

    return this.prisma.reservacion.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        paquete: {
          select: { id: true, destino: true, fechaInicio: true, fechaFin: true, precio: true },
        },
        cliente: { select: { id: true, nombre: true, email: true } },
        creadoPor: { select: { id: true, nombre: true, rol: true } },
      },
    });
  }

  async findOne(id: string, user: JwtUser) {
    const reservacion = await this.prisma.reservacion.findUnique({
      where: { id },
      include: {
        paquete: true,
        cliente: { select: { id: true, nombre: true, email: true } },
      },
    });

    if (!reservacion) {
      throw new NotFoundException('Reservación no encontrada');
    }

    // Si un CLIENTE intenta ver una reservación ajena, responder 403
    if (user.rol === Rol.CLIENTE && reservacion.clienteId !== user.userId) {
      throw new ForbiddenException('No tienes permiso para ver esta reservación');
    }

    return reservacion;
  }

  async updateEstado(id: string, dto: UpdateEstadoReservacionDto) {
    let cupoDevuelto = false;

    const actualizada = await this.prisma.$transaction(async (tx) => {
      const reservacion = await tx.reservacion.findUnique({ where: { id } });
      if (!reservacion) {
        throw new NotFoundException('Reservación no encontrada');
      }

      if (reservacion.estadoPago === EstadoPago.CANCELADA) {
        throw new BadRequestException('Una reservación cancelada no puede cambiar de estado');
      }

      if (reservacion.estadoPago === dto.estadoPago) {
        return reservacion;
      }

      // Si pasa a CANCELADA, devolver el cupo al paquete
      if (dto.estadoPago === EstadoPago.CANCELADA) {
        await tx.$executeRaw`
          UPDATE paquetes
          SET cupo_disponible = cupo_disponible + ${reservacion.numPersonas},
              updated_at = NOW()
          WHERE id = ${reservacion.paqueteId}::uuid
        `;
        cupoDevuelto = true;
      }

      return tx.reservacion.update({
        where: { id },
        data: { estadoPago: dto.estadoPago },
        include: {
          paquete: { select: { id: true, destino: true } },
          cliente: { select: { id: true, nombre: true, email: true } },
        },
      });
    });

    if (cupoDevuelto) {
      await this.paquetesService.invalidateCache();
    }

    return actualizada;
  }

  async listClientes() {
    return this.prisma.usuario.findMany({
      where: { rol: Rol.CLIENTE },
      select: { id: true, nombre: true, email: true },
      orderBy: { nombre: 'asc' },
    });
  }
}