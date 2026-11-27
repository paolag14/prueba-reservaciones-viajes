import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';

describe('AuthService', () => {
  let service: AuthService;

  const mockPrisma = {
    usuario: { findUnique: jest.fn() },
  };

  const mockJwt = {
    signAsync: jest.fn().mockResolvedValue('fake-jwt-token'),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: JwtService, useValue: mockJwt },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('debe emitir JWT cuando las credenciales son válidas', async () => {
    const hash = await bcrypt.hash('Password123!', 10);
    mockPrisma.usuario.findUnique.mockResolvedValue({
      id: 'u-1',
      email: 'cliente@viajeslili.com',
      nombre: 'Carlos',
      rol: 'CLIENTE',
      passwordHash: hash,
    });

    const res = await service.login({
      email: 'cliente@viajeslili.com',
      password: 'Password123!',
    });

    expect(res.access_token).toBe('fake-jwt-token');
    expect(res.user.rol).toBe('CLIENTE');
  });

  it('debe lanzar UnauthorizedException si el usuario no existe', async () => {
    mockPrisma.usuario.findUnique.mockResolvedValue(null);

    await expect(
      service.login({ email: 'noexiste@viajeslili.com', password: 'Password123!' }),
    ).rejects.toThrow(UnauthorizedException);
  });
});