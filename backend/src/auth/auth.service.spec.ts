import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';

jest.mock('bcrypt');

describe('AuthService', () => {
  let service: AuthService;
  let prisma: { usuario: { findUnique: jest.Mock } };
  let jwtService: { signAsync: jest.Mock };

  beforeEach(async () => {
    prisma = {
      usuario: {
        findUnique: jest.fn(),
      },
    };
    jwtService = {
      signAsync: jest.fn().mockResolvedValue('mock.jwt.token'),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwtService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  describe('cuando las credenciales son válidas', () => {
    let result: Awaited<ReturnType<AuthService['login']>>;

    beforeEach(async () => {
      prisma.usuario.findUnique.mockResolvedValue({
        id: 'user-1',
        nombre: 'Admin Lili',
        email: 'admin@viajeslili.com',
        passwordHash: 'hashed',
        rol: 'ADMIN',
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      result = await service.login({
        email: 'admin@viajeslili.com',
        password: 'Password123!',
      });
    });

    it('debe retornar el access_token generado', () => {
      expect(result.access_token).toBe('mock.jwt.token');
    });

    it('debe retornar el correo del usuario autenticado', () => {
      expect(result.user.email).toBe('admin@viajeslili.com');
    });

    it('debe retornar el rol del usuario autenticado', () => {
      expect(result.user.rol).toBe('ADMIN');
    });
  });

  describe('cuando el usuario no existe', () => {
    let loginPromise: Promise<unknown>;

    beforeEach(() => {
      prisma.usuario.findUnique.mockResolvedValue(null);
      loginPromise = service.login({
        email: 'noexiste@viajeslili.com',
        password: 'Password123!',
      });
    });

    it('debe lanzar UnauthorizedException', async () => {
      await expect(loginPromise).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('cuando la contraseña es incorrecta', () => {
    let loginPromise: Promise<unknown>;

    beforeEach(() => {
      prisma.usuario.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'admin@viajeslili.com',
        passwordHash: 'hashed',
        rol: 'ADMIN',
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);
      loginPromise = service.login({
        email: 'admin@viajeslili.com',
        password: 'WrongPass',
      });
    });

    it('debe lanzar UnauthorizedException', async () => {
      await expect(loginPromise).rejects.toThrow(UnauthorizedException);
    });
  });
});