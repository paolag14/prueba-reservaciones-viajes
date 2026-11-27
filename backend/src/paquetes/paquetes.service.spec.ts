import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { PaquetesService } from './paquetes.service';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

describe('PaquetesService', () => {
  let service: PaquetesService;

  const mockPrisma = {
    $transaction: jest.fn(),
    paquete: {
      findMany: jest.fn(),
      count: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    reservacion: { count: jest.fn() },
  };

  const mockRedis = {
    get: jest.fn(),
    set: jest.fn(),
    delByPattern: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaquetesService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: RedisService, useValue: mockRedis },
      ],
    }).compile();

    service = module.get<PaquetesService>(PaquetesService);
  });

  it('debe devolver datos desde caché Redis si existen (cache hit)', async () => {
    const cachedResponse = { data: [{ id: '1', destino: 'Cancún' }], meta: { total: 1 } };
    mockRedis.get.mockResolvedValue(cachedResponse);

    const result = await service.findAll({ page: 1, limit: 10 });

    expect(result).toEqual(cachedResponse);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it('debe consultar PostgreSQL con filtros y guardar en Redis en cache miss', async () => {
    mockRedis.get.mockResolvedValue(null);
    mockPrisma.$transaction.mockResolvedValue([[{ id: '1', destino: 'Cancún' }], 1]);

    const result = await service.findAll({
      destino: 'Cancún',
      fechaDesde: '2026-12-01',
      fechaHasta: '2026-12-31',
      precioMax: 15000,
      page: 1,
      limit: 10,
    });

    expect(result.meta.total).toBe(1);
    expect(mockRedis.set).toHaveBeenCalledTimes(1);
  });

  it('debe lanzar NotFoundException si el paquete no existe', async () => {
    mockPrisma.paquete.findUnique.mockResolvedValue(null);
    await expect(service.findOne('inexistente')).rejects.toThrow(NotFoundException);
  });

  it('debe crear paquete e invalidar caché de Redis', async () => {
    mockPrisma.paquete.create.mockResolvedValue({ id: 'pkg-nuevo', destino: 'Mérida' });

    const res = await service.create({
      destino: 'Mérida',
      descripcion: 'Tour cenotes',
      fechaInicio: '2026-12-01',
      fechaFin: '2026-12-05',
      precio: 9000,
      cupoTotal: 10,
    });

    expect(res.destino).toBe('Mérida');
    expect(mockRedis.delByPattern).toHaveBeenCalledWith('paquetes:list:*');
  });

  it('debe rechazar fechaFin anterior a fechaInicio', async () => {
    await expect(
      service.create({
        destino: 'Mérida',
        descripcion: 'Tour',
        fechaInicio: '2026-12-10',
        fechaFin: '2026-12-05',
        precio: 9000,
        cupoTotal: 10,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('debe impedir reducir cupoTotal por debajo de los lugares ya reservados', async () => {
    mockPrisma.paquete.findUnique.mockResolvedValue({
      id: 'pkg-1',
      cupoTotal: 10,
      cupoDisponible: 4, // 6 ya reservados
    });

    await expect(service.update('pkg-1', { cupoTotal: 5 })).rejects.toThrow(BadRequestException);
  });

  it('debe actualizar paquete correctamente e invalidar caché', async () => {
    mockPrisma.paquete.findUnique.mockResolvedValue({
      id: 'pkg-1',
      cupoTotal: 10,
      cupoDisponible: 10,
    });
    mockPrisma.paquete.update.mockResolvedValue({ id: 'pkg-1', precio: 8500 });

    const res = await service.update('pkg-1', { precio: 8500, cupoTotal: 12 });
    expect(res.precio).toBe(8500);
    expect(mockRedis.delByPattern).toHaveBeenCalledTimes(1);
  });

  it('debe eliminar paquete sin reservaciones activas e invalidar caché', async () => {
    mockPrisma.paquete.findUnique.mockResolvedValue({ id: 'pkg-1' });
    mockPrisma.reservacion.count.mockResolvedValue(0);
    mockPrisma.paquete.delete.mockResolvedValue({ id: 'pkg-1' });

    const res = await service.remove('pkg-1');
    expect(res.deleted).toBe(true);
    expect(mockRedis.delByPattern).toHaveBeenCalledTimes(1);
  });
});