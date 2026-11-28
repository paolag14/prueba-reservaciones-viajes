import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LoginPage } from '../pages/LoginPage';
import { PaquetesPage } from '../pages/PaquetesPage';
import { CreateReservacionPage } from '../pages/CreateReservacionPage';
import { useAuthStore } from '../store/useAuthStore';
import { apiClient } from '../api/client';

vi.mock('../api/client', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('Pruebas de Componentes Frontend - Viajes Lili', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('LoginPage - Validación de formulario', () => {
    beforeEach(async () => {
      useAuthStore.setState({ token: null, user: null, isLoading: false, error: null });

      render(
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>,
      );

      fireEvent.change(screen.getByLabelText(/correo electrónico/i), {
        target: { value: 'correo-invalido' },
      });
      fireEvent.change(screen.getByLabelText(/contraseña/i), {
        target: { value: '123' },
      });
      fireEvent.click(screen.getByRole('button', { name: /iniciar sesión/i }));

      await waitFor(() => {
        expect(screen.getByText(/ingresa un correo electrónico válido/i)).toBeInTheDocument();
      });
    });

    it('debe mostrar mensaje de error para correo electrónico inválido', () => {
      expect(screen.getByText(/ingresa un correo electrónico válido/i)).toBeInTheDocument();
    });

    it('debe mostrar mensaje de error para contraseña menor a 6 caracteres', () => {
      expect(
        screen.getByText(/la contraseña debe tener al menos 6 caracteres/i),
      ).toBeInTheDocument();
    });
  });

  describe('PaquetesPage - Renderizado del catálogo con datos simulados', () => {
    beforeEach(async () => {
      useAuthStore.setState({
        token: 'fake-token',
        user: { id: '1', nombre: 'Cliente', email: 'c@test.com', rol: 'CLIENTE' },
      });

      vi.mocked(apiClient.get).mockResolvedValue({
        data: {
          data: [
            {
              id: 'pkg-1',
              destino: 'Cancún Todo Incluido',
              descripcion: 'Hotel frente al mar',
              fechaInicio: '2026-07-10T00:00:00.000Z',
              fechaFin: '2026-07-15T00:00:00.000Z',
              precio: '12500',
              cupoTotal: 20,
              cupoDisponible: 15,
              activo: true,
            },
          ],
          meta: {
            total: 1,
            page: 1,
            limit: 9,
            totalPages: 1,
          },
        },
      });

      render(
        <MemoryRouter>
          <PaquetesPage />
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByText('Cancún Todo Incluido')).toBeInTheDocument();
      });
    });

    it('debe renderizar el destino del paquete turístico', () => {
      expect(screen.getByText('Cancún Todo Incluido')).toBeInTheDocument();
    });

    it('debe renderizar el cupo disponible del paquete', () => {
      expect(screen.getByText(/15 lugares/i)).toBeInTheDocument();
    });
  });

  describe('CreateReservacionPage - Manejo de error 409 (sin cupo suficiente)', () => {
    beforeEach(async () => {
      useAuthStore.setState({
        token: 'fake-token',
        user: { id: '1', nombre: 'Cliente', email: 'c@test.com', rol: 'CLIENTE' },
      });

      vi.mocked(apiClient.get).mockResolvedValue({
        data: {
          data: [
            {
              id: 'pkg-oaxaca',
              destino: 'Oaxaca Cultural',
              fechaInicio: '2026-08-01T00:00:00.000Z',
              fechaFin: '2026-08-04T00:00:00.000Z',
              precio: '6000',
              cupoTotal: 10,
              cupoDisponible: 2,
              activo: true,
            },
          ],
          meta: {
            total: 1,
            page: 1,
            limit: 50,
            totalPages: 1,
          },
        },
      });

      vi.mocked(apiClient.post).mockRejectedValue({
        response: {
          status: 409,
          data: { message: 'Cupo insuficiente. Lugares disponibles: 2' },
        },
      });

      render(
        <MemoryRouter>
          <CreateReservacionPage />
        </MemoryRouter>,
      );

      const select = screen.getByLabelText(/paquete turístico/i) as HTMLSelectElement;
      await waitFor(() => {
        expect(select.options.length).toBeGreaterThan(1);
      });

      fireEvent.change(select, {
        target: { value: select.options[1].value },
      });
      fireEvent.change(screen.getByLabelText(/número de personas/i), {
        target: { value: '5' },
      });
      fireEvent.click(screen.getByRole('button', { name: /confirmar reservación/i }));

      await waitFor(() => {
        expect(screen.getByRole('alert')).toBeInTheDocument();
      });
    });

    it('debe mostrar la alerta de cupo insuficiente en pantalla', () => {
      expect(screen.getByRole('alert')).toHaveTextContent(/cupo insuficiente/i);
    });
  });
});