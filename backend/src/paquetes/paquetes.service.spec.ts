import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { PaquetesService } from './paquetes.service';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { BadRequestException, NotFoundException } from '@nestjs/common';

describe('PaquetesService', () => {
  let service: PaquetesService;
  let prisma: {
    $transaction: jest.Mock;
    paquete: {
      findMany: jest.Mock;
      count: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      delete: jest.Mock;
    };
    reservacion: {
      count: jest.Mock;
    };
  };
  let redis: {
    get: jest.Mock;
    set: jest.Mock;
    delByPattern: jest.Mock;
  };

  beforeEach(async () => {
    prisma = {
      $transaction: jest.fn((queries) => Promise.all(queries)),
      paquete: {
        findMany: jest.fn(),
        count: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      reservacion: {
        count: jest.fn(),
      },
    };
    redis = {
      get: jest.fn(),
      set: jest.fn(),
      delByPattern: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaquetesService,
        { provide: PrismaService, useValue: prisma },
        { provide: RedisService, useValue: redis },
      ],
    }).compile();

    service = module.get<PaquetesService>(PaquetesService);
  });

  describe('findAll con cache hit en Redis', () => {
    const cachedResponse = { data: [{ id: 'pkg-1', destino: 'Cancún' }], total: 1, page: 1, limit: 10 };
    let result: unknown;

    beforeEach(async () => {
      redis.get.mockResolvedValue(cachedResponse);
      result = await service.findAll({});
    });

    it('debe retornar los datos almacenados en caché', () => {
      expect(result).toEqual(cachedResponse);
    });

    it('no debe consultar la base de datos PostgreSQL', () => {
      expect(prisma.paquete.findMany).not.toHaveBeenCalled();
    });
  });

  describe('findAll con cache miss en Redis', () => {
    let result: Awaited<ReturnType<PaquetesService['findAll']>>;

    beforeEach(async () => {
      redis.get.mockResolvedValue(null);
      prisma.paquete.findMany.mockResolvedValue([{ id: 'pkg-2', destino: 'Oaxaca' }]);
      prisma.paquete.count.mockResolvedValue(1);
      result = await service.findAll({ destino: 'Oaxaca' });
    });

    it('debe retornar los registros obtenidos de PostgreSQL', () => {
      expect(result.data).toHaveLength(1);
    });

    it('debe almacenar el resultado en Redis', () => {
      expect(redis.set).toHaveBeenCalledTimes(1);
    });
  });

  describe('create con fechas inválidas', () => {
    let createPromise: Promise<unknown>;

    beforeEach(() => {
      createPromise = service.create({
        destino: 'Los Cabos',
        descripcion: 'Viaje a la playa',
        fechaInicio: '2026-12-20',
        fechaFin: '2026-12-15',
        precio: 12000,
        cupoTotal: 10,
      });
    });

    it('debe lanzar BadRequestException cuando fechaFin es anterior a fechaInicio', async () => {
      await expect(createPromise).rejects.toThrow(BadRequestException);
    });
  });

  describe('create con datos válidos', () => {
    let created: unknown;

    beforeEach(async () => {
      prisma.paquete.create.mockResolvedValue({ id: 'pkg-new', destino: 'Mérida' });
      created = await service.create({
        destino: 'Mérida',
        descripcion: 'Tour cultural y cenotes',
        fechaInicio: '2026-12-10',
        fechaFin: '2026-12-15',
        precio: 8500,
        cupoTotal: 12,
      });
    });

    it('debe retornar el paquete creado', () => {
      expect(created).toEqual({ id: 'pkg-new', destino: 'Mérida' });
    });

    it('debe invalidar el patrón de caché de paquetes en Redis', () => {
      expect(redis.delByPattern).toHaveBeenCalledWith('paquetes:list:*');
    });
  });

  describe('remove cuando existen reservaciones en el historial del paquete', () => {
    let removePromise: Promise<unknown>;

    beforeEach(() => {
      prisma.paquete.findUnique.mockResolvedValue({ id: 'pkg-1', destino: 'Cancún' });
      prisma.reservacion.count.mockResolvedValue(2);
      removePromise = service.remove('pkg-1');
    });

    it('debe lanzar BadRequestException para proteger la integridad referencial', async () => {
      await expect(removePromise).rejects.toThrow(BadRequestException);
    });
  });

  describe('findOne cuando el paquete no existe', () => {
  let findPromise: Promise<unknown>;

  beforeEach(() => {
    prisma.paquete.findUnique.mockResolvedValue(null);
    findPromise = service.findOne('pkg-inexistente');
  });

  it('debe lanzar NotFoundException', async () => {
    await expect(findPromise).rejects.toThrow(NotFoundException);
  });
  });

  describe('update con datos válidos', () => {
    let updated: unknown;

    beforeEach(async () => {
      prisma.paquete.findUnique.mockResolvedValue({
        id: 'pkg-1',
        destino: 'Cancún',
        fechaInicio: new Date('2026-12-10'),
        fechaFin: new Date('2026-12-15'),
        cupoTotal: 20,
        cupoDisponible: 15,
      });
      prisma.paquete.update.mockResolvedValue({
        id: 'pkg-1',
        destino: 'Cancún VIP',
      });

      updated = await service.update('pkg-1', { destino: 'Cancún VIP' });
    });

    it('debe retornar el paquete actualizado', () => {
      expect(updated).toEqual({ id: 'pkg-1', destino: 'Cancún VIP' });
    });

    it('debe invalidar el patrón de caché de paquetes en Redis', () => {
      expect(redis.delByPattern).toHaveBeenCalledWith('paquetes:list:*');
    });
  });
});