import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { EstadoPago, Rol } from '@prisma/client';
import { ReservacionesService } from './reservaciones.service';
import { PrismaService } from '../prisma/prisma.service';
import { PaquetesService } from '../paquetes/paquetes.service';
import { RabbitmqService } from '../rabbitmq/rabbitmq.service';

describe('ReservacionesService', () => {
  let service: ReservacionesService;
  let txMock: {
    $queryRaw: jest.Mock;
    $executeRaw: jest.Mock;
    reservacion: { create: jest.Mock; findUnique: jest.Mock; update: jest.Mock };
  };
  let prisma: {
    $transaction: jest.Mock;
    reservacion: { findUnique: jest.Mock; findMany: jest.Mock; count: jest.Mock };
    usuario: { findUnique: jest.Mock };
  };
  let paquetesService: { invalidateCache: jest.Mock };
  let rabbitmq: { publish: jest.Mock };

  beforeEach(async () => {
    txMock = {
      $queryRaw: jest.fn(),
      $executeRaw: jest.fn(),
      reservacion: {
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
    };

    prisma = {
      $transaction: jest.fn((cb) => cb(txMock)),
      reservacion: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
      },
      usuario: {
        findUnique: jest.fn(),
      },
    };

    paquetesService = { invalidateCache: jest.fn() };
    rabbitmq = { publish: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReservacionesService,
        { provide: PrismaService, useValue: prisma },
        { provide: PaquetesService, useValue: paquetesService },
        { provide: RabbitmqService, useValue: rabbitmq },
      ],
    }).compile();

    service = module.get<ReservacionesService>(ReservacionesService);
  });

  describe('create cuando hay cupo suficiente', () => {
    let result: unknown;

    beforeEach(async () => {
      txMock.$queryRaw.mockResolvedValue([
        {
          id: 'pkg-1',
          destino: 'Cancún',
          precio: 5000,
          cupo_disponible: 5,
          activo: true,
        },
      ]);
      txMock.$executeRaw.mockResolvedValue(1);
      txMock.reservacion.create.mockResolvedValue({
        id: 'res-1',
        clienteId: 'cli-1',
        paqueteId: 'pkg-1',
        numPersonas: 2,
        total: 10000,
        estadoPago: EstadoPago.PENDIENTE,
        cliente: { id: 'cli-1', nombre: 'Ana', email: 'ana@test.com' },
        paquete: { id: 'pkg-1', destino: 'Cancún' },
      });

      result = await service.create(
        { paqueteId: 'pkg-1', numPersonas: 2 },
        { userId: 'cli-1', rol: Rol.CLIENTE },
      );
    });

    it('debe crear la reservación con el total calculado', () => {
      expect(result).toMatchObject({ id: 'res-1', total: 10000 });
    });

    it('debe descontar el cupo disponible dentro de la transacción', () => {
      expect(txMock.$executeRaw).toHaveBeenCalledTimes(1);
    });

    it('debe invalidar la caché de paquetes en Redis', () => {
      expect(paquetesService.invalidateCache).toHaveBeenCalledTimes(1);
    });

    it('debe publicar el evento reserva.creada en RabbitMQ', () => {
      expect(rabbitmq.publish).toHaveBeenCalledTimes(1);
    });
  });

  describe('create cuando el cupo es insuficiente', () => {
    let createPromise: Promise<unknown>;

    beforeEach(() => {
      txMock.$queryRaw.mockResolvedValue([
        {
          id: 'pkg-1',
          destino: 'Oaxaca',
          precio: 4000,
          cupo_disponible: 1,
          activo: true,
        },
      ]);

      createPromise = service.create(
        { paqueteId: 'pkg-1', numPersonas: 3 },
        { userId: 'cli-1', rol: Rol.CLIENTE },
      );
    });

    it('debe lanzar ConflictException (409)', async () => {
      await expect(createPromise).rejects.toThrow(ConflictException);
    });

    it('no debe ejecutar la actualización de cupo en base de datos', async () => {
      await expect(createPromise).rejects.toThrow();
      expect(txMock.$executeRaw).not.toHaveBeenCalled();
    });
  });

  describe('create cuando el paquete no existe o está inactivo', () => {
    let createPromise: Promise<unknown>;

    beforeEach(() => {
      txMock.$queryRaw.mockResolvedValue([]);

      createPromise = service.create(
        { paqueteId: 'pkg-inactivo', numPersonas: 1 },
        { userId: 'cli-1', rol: Rol.CLIENTE },
      );
    });

    it('debe lanzar NotFoundException', async () => {
      await expect(createPromise).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateEstado al cancelar una reservación activa', () => {
    beforeEach(async () => {
      txMock.reservacion.findUnique.mockResolvedValue({
        id: 'res-1',
        paqueteId: 'pkg-1',
        numPersonas: 3,
        estadoPago: EstadoPago.PENDIENTE,
      });
      txMock.$executeRaw.mockResolvedValue(1);
      txMock.reservacion.update.mockResolvedValue({
        id: 'res-1',
        estadoPago: EstadoPago.CANCELADA,
      });

      await service.updateEstado('res-1', { estadoPago: EstadoPago.CANCELADA });
    });

    it('debe devolver el cupo reservado al paquete en la transacción', () => {
      expect(txMock.$executeRaw).toHaveBeenCalledTimes(1);
    });

    it('debe invalidar la caché de paquetes en Redis', () => {
      expect(paquetesService.invalidateCache).toHaveBeenCalledTimes(1);
    });
  });

  describe('findOne con control de acceso por rol CLIENTE', () => {
    beforeEach(() => {
      prisma.reservacion.findUnique.mockResolvedValue({
        id: 'res-99',
        clienteId: 'cliente-dueno',
        paqueteId: 'pkg-1',
      });
    });

    it('debe lanzar ForbiddenException (403) si otro cliente intenta consultarla', async () => {
      await expect(
        service.findOne('res-99', { userId: 'cliente-intruso', rol: Rol.CLIENTE }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('debe permitir la consulta al cliente propietario de la reservación', async () => {
      await expect(
        service.findOne('res-99', { userId: 'cliente-dueno', rol: Rol.CLIENTE }),
      ).resolves.toMatchObject({ id: 'res-99' });
    });
  });
});