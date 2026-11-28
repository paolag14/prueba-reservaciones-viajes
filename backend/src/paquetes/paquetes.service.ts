import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { CreatePaqueteDto, UpdatePaqueteDto, FilterPaquetesDto } from './dto/paquete.dto';

@Injectable()
export class PaquetesService {
  private readonly CACHE_PREFIX = 'paquetes:list';

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async findAll(filters: FilterPaquetesDto) {
    const page = filters.page ?? 1;
    const limit = filters.limit ?? 10;
    const cacheKey = `${this.CACHE_PREFIX}:${JSON.stringify({ ...filters, page, limit })}`;

    const cached = await this.redis.get(cacheKey);
    if (cached) {
      return cached;
    }

    const where: Prisma.PaqueteWhereInput = {};

    if (filters.destino) {
      where.destino = { contains: filters.destino.trim(), mode: 'insensitive' };
    }
    if (filters.fechaDesde || filters.fechaHasta) {
      where.fechaInicio = {};
      if (filters.fechaDesde) where.fechaInicio.gte = new Date(filters.fechaDesde);
      if (filters.fechaHasta) where.fechaInicio.lte = new Date(filters.fechaHasta);
    }
    if (filters.precioMax !== undefined) {
      where.precio = { lte: filters.precioMax };
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.paquete.findMany({
        where,
        orderBy: { fechaInicio: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.paquete.count({ where }),
    ]);

    const result = {
      data: items,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };

    await this.redis.set(cacheKey, result, 60);
    return result;
  }

  async findOne(id: string) {
    const paquete = await this.prisma.paquete.findUnique({ where: { id } });
    if (!paquete) {
      throw new NotFoundException('Paquete de viaje no encontrado');
    }
    return paquete;
  }

  async create(dto: CreatePaqueteDto) {
    const inicio = new Date(dto.fechaInicio);
    const fin = new Date(dto.fechaFin);
    if (fin < inicio) {
      throw new BadRequestException('La fecha de fin no puede ser anterior a la fecha de inicio');
    }

    const paquete = await this.prisma.paquete.create({
      data: {
        destino: dto.destino.trim(),
        descripcion: dto.descripcion.trim(),
        fechaInicio: inicio,
        fechaFin: fin,
        precio: dto.precio,
        cupoTotal: dto.cupoTotal,
        cupoDisponible: dto.cupoTotal,
      },
    });

    await this.invalidateCache();
    return paquete;
  }

  async update(id: string, dto: UpdatePaqueteDto) {
    const existente = await this.findOne(id);

    const data: Prisma.PaqueteUpdateInput = {};
    if (dto.destino !== undefined) data.destino = dto.destino.trim();
    if (dto.descripcion !== undefined) data.descripcion = dto.descripcion.trim();
    if (dto.fechaInicio !== undefined) data.fechaInicio = new Date(dto.fechaInicio);
    if (dto.fechaFin !== undefined) data.fechaFin = new Date(dto.fechaFin);
    if (dto.precio !== undefined) data.precio = dto.precio;

    if (dto.cupoTotal !== undefined) {
      const reservados = existente.cupoTotal - existente.cupoDisponible;
      if (dto.cupoTotal < reservados) {
        throw new BadRequestException(
          `No se puede reducir el cupo total por debajo de los lugares ya reservados (${reservados})`,
        );
      }
      data.cupoTotal = dto.cupoTotal;
      data.cupoDisponible = dto.cupoTotal - reservados;
    }

    const actualizado = await this.prisma.paquete.update({
      where: { id },
      data,
    });

    await this.invalidateCache();
    return actualizado;
  }

  async remove(id: string) {
    await this.findOne(id);
    const totalReservas = await this.prisma.reservacion.count({
      where: { paqueteId: id },
    });
    if (totalReservas > 0) {
      throw new BadRequestException(
        'No se puede eliminar un paquete que ya tiene reservaciones registradas en su historial',
      );
    }

    await this.prisma.paquete.delete({ where: { id } });
    await this.invalidateCache();
    return { deleted: true };
  }

  async invalidateCache() {
    await this.redis.delByPattern(`${this.CACHE_PREFIX}:*`);
  }
}