import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { EstadoPago, Rol } from '@prisma/client';
import { ReservacionesService } from './reservaciones.service';
import { PrismaService } from '../prisma/prisma.service';
import { PaquetesService } from '../paquetes/paquetes.service';
import { RabbitmqService } from '../rabbitmq/rabbitmq.service';

describe('ReservacionesService', () => {
  let service: ReservacionesService;

  const mockTx = {
    $queryRaw: jest.fn(),
    $executeRaw: jest.fn(),
    reservacion: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  };

  const mockPrisma = {
    $transaction: jest.fn((cb) => cb(mockTx)),
    usuario: { findUnique: jest.fn(), findMany: jest.fn() },
    reservacion: { findMany: jest.fn(), findUnique: jest.fn() },
  };

  const mockPaquetesService = {
    invalidateCache: jest.fn(),
  };

  const mockRabbitmq = {
    publish: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReservacionesService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: PaquetesService, useValue: mockPaquetesService },
        { provide: RabbitmqService, useValue: mockRabbitmq },
      ],
    }).compile();

    service = module.get<ReservacionesService>(ReservacionesService);
  });

  it('debe crear una reservación, descontar cupo, invalidar caché y publicar evento', async () => {
    mockTx.$queryRaw.mockResolvedValue([
      { id: 'pkg-1', destino: 'Cancún', precio: '5000', cupo_disponible: 5 },
    ]);
    mockTx.reservacion.create.mockResolvedValue({
      id: 'res-1',
      clienteId: 'cli-1',
      paqueteId: 'pkg-1',
      numPersonas: 2,
      precioTotal: 10000,
      estadoPago: EstadoPago.PENDIENTE,
      paquete: { destino: 'Cancún' },
      cliente: { id: 'cli-1', email: 'cliente@viajeslili.com', nombre: 'Carlos' },
    });

    const result = await service.create(
      { paqueteId: 'pkg-1', numPersonas: 2 },
      { userId: 'cli-1', email: 'cliente@viajeslili.com', rol: Rol.CLIENTE },
    );

    expect(result.id).toBe('res-1');
    expect(mockTx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(mockPaquetesService.invalidateCache).toHaveBeenCalledTimes(1);
    expect(mockRabbitmq.publish).toHaveBeenCalledWith(
      'reserva.creada',
      expect.objectContaining({ reservacionId: 'res-1', numPersonas: 2 }),
    );
  });

  it('debe lanzar ConflictException (409) cuando no hay cupo suficiente', async () => {
    mockTx.$queryRaw.mockResolvedValue([
      { id: 'pkg-1', destino: 'Oaxaca', precio: '7900', cupo_disponible: 1 },
    ]);

    await expect(
      service.create(
        { paqueteId: 'pkg-1', numPersonas: 3 },
        { userId: 'cli-1', email: 'cliente@viajeslili.com', rol: Rol.CLIENTE },
      ),
    ).rejects.toThrow(ConflictException);

    expect(mockTx.reservacion.create).not.toHaveBeenCalled();
    expect(mockRabbitmq.publish).not.toHaveBeenCalled();
  });

  it('debe lanzar ForbiddenException (403) si un CLIENTE consulta una reservación ajena', async () => {
    mockPrisma.reservacion.findUnique.mockResolvedValue({
      id: 'res-99',
      clienteId: 'otro-cliente-id',
    });

    await expect(
      service.findOne('res-99', {
        userId: 'cli-1',
        email: 'cliente@viajeslili.com',
        rol: Rol.CLIENTE,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('debe devolver el cupo e invalidar caché cuando se cancela una reservación', async () => {
    mockTx.reservacion.findUnique.mockResolvedValue({
      id: 'res-1',
      paqueteId: 'pkg-1',
      numPersonas: 2,
      estadoPago: EstadoPago.PENDIENTE,
    });
    mockTx.reservacion.update.mockResolvedValue({
      id: 'res-1',
      estadoPago: EstadoPago.CANCELADA,
    });

    const res = await service.updateEstado('res-1', { estadoPago: EstadoPago.CANCELADA });

    expect(res.estadoPago).toBe(EstadoPago.CANCELADA);
    expect(mockTx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(mockPaquetesService.invalidateCache).toHaveBeenCalledTimes(1);
  });

  it('debe rechazar cambiar el estado de una reservación ya cancelada', async () => {
    mockTx.reservacion.findUnique.mockResolvedValue({
      id: 'res-1',
      estadoPago: EstadoPago.CANCELADA,
    });

    await expect(
      service.updateEstado('res-1', { estadoPago: EstadoPago.PAGADA }),
    ).rejects.toThrow(BadRequestException);
  });
});