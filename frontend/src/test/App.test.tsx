import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LoginPage } from '../pages/LoginPage';
import { PaquetesPage } from '../pages/PaquetesPage';
import { CreateReservacionPage } from '../pages/CreateReservacionPage';
import { useAuthStore } from '../store/useAuthStore';
import { useBookingStore } from '../store/useBookingStore';
import { apiClient } from '../api/client';

vi.mock('../api/client', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('Frontend Viajes Lili', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      token: 'fake-token',
      user: { id: 'u-1', email: 'cliente@viajeslili.com', nombre: 'Carlos', rol: 'CLIENTE' },
      sessionExpiredMsg: null,
    });
  });

  it('1. Valida el formulario de Login mostrando errores de Zod', async () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /iniciar sesión/i }));

    expect(await screen.findByText(/ingresa un correo electrónico válido/i)).toBeInTheDocument();
    expect(
      await screen.findByText(/la contraseña debe tener al menos 6 caracteres/i),
    ).toBeInTheDocument();
  });

  it('2. Renderiza el listado de paquetes con datos simulados', async () => {
    useBookingStore.setState({
      paquetes: [
        {
          id: 'pkg-1',
          destino: 'Cancún Todo Incluido',
          descripcion: '4 días frente al mar',
          fechaInicio: '2026-12-15',
          fechaFin: '2026-12-18',
          precio: 12500,
          cupoTotal: 20,
          cupoDisponible: 15,
        },
      ],
      meta: { total: 1, page: 1, limit: 6, totalPages: 1 },
      loadingPaquetes: false,
      errorPaquetes: null,
      fetchPaquetes: vi.fn(),
    });

    render(
      <MemoryRouter>
        <PaquetesPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('Cancún Todo Incluido')).toBeInTheDocument();
    expect(screen.getByText('15 lugares')).toBeInTheDocument();
  });

  it('3. Muestra mensaje claro cuando la API devuelve 409 (sin cupo suficiente)', async () => {
    useBookingStore.setState({
      paquetes: [
        {
          id: 'pkg-oax',
          destino: 'Oaxaca Cultural',
          descripcion: 'Tour mezcal',
          fechaInicio: '2027-02-05',
          fechaFin: '2027-02-08',
          precio: 7900,
          cupoTotal: 2,
          cupoDisponible: 1,
        },
      ],
      fetchPaquetes: vi.fn(),
    });

    vi.mocked(apiClient.post).mockRejectedValueOnce({
      response: {
        status: 409,
        data: { message: 'Cupo insuficiente. Disponibles: 1, solicitados: 3' },
      },
    });

    render(
      <MemoryRouter>
        <CreateReservacionPage />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/paquete turístico/i), {
      target: { value: 'pkg-oax' },
    });
    fireEvent.change(screen.getByLabelText(/número de personas/i), {
      target: { value: '3' },
    });
    fireEvent.click(screen.getByRole('button', { name: /confirmar reservación/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/cupo insuficiente/i);
    });
  });
});