import { create } from 'zustand';
import { apiClient } from '../api/client';
import type { Paquete, PaquetesResponse, Reservacion, EstadoPago } from '../types';

export interface PaqueteFilters {
  destino: string;
  fechaDesde: string;
  fechaHasta: string;
  precioMax: string;
  page: number;
  limit: number;
}

interface BookingState {
  paquetes: Paquete[];
  meta: { total: number; page: number; limit: number; totalPages: number };
  filters: PaqueteFilters;
  loadingPaquetes: boolean;
  errorPaquetes: string | null;

  reservaciones: Reservacion[];
  loadingReservaciones: boolean;
  errorReservaciones: string | null;

  setFilters: (partial: Partial<PaqueteFilters>) => void;
  resetFilters: () => void;
  fetchPaquetes: () => Promise<void>;
  fetchReservaciones: () => Promise<void>;
  cambiarEstadoReservacion: (id: string, estadoPago: EstadoPago) => Promise<void>;
}

const defaultFilters: PaqueteFilters = {
  destino: '',
  fechaDesde: '',
  fechaHasta: '',
  precioMax: '',
  page: 1,
  limit: 6,
};

export const useBookingStore = create<BookingState>((set, get) => ({
  paquetes: [],
  meta: { total: 0, page: 1, limit: 6, totalPages: 1 },
  filters: { ...defaultFilters },
  loadingPaquetes: false,
  errorPaquetes: null,

  reservaciones: [],
  loadingReservaciones: false,
  errorReservaciones: null,

  setFilters: (partial) =>
    set((state) => ({
      filters: { ...state.filters, ...partial, page: partial.page ?? 1 },
    })),

  resetFilters: () => set({ filters: { ...defaultFilters } }),

  fetchPaquetes: async () => {
    set({ loadingPaquetes: true, errorPaquetes: null });
    try {
      const { filters } = get();
      const params: Record<string, string | number> = {
        page: filters.page,
        limit: filters.limit,
      };
      if (filters.destino.trim()) params.destino = filters.destino.trim();
      if (filters.fechaDesde) params.fechaDesde = filters.fechaDesde;
      if (filters.fechaHasta) params.fechaHasta = filters.fechaHasta;
      if (filters.precioMax) params.precioMax = Number(filters.precioMax);

      const { data } = await apiClient.get<PaquetesResponse>('/paquetes', { params });
      set({
        paquetes: data.data,
        meta: data.meta,
        loadingPaquetes: false,
      });
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Error al cargar paquetes de viaje';
      set({ errorPaquetes: Array.isArray(msg) ? msg.join(', ') : msg, loadingPaquetes: false });
    }
  },

  fetchReservaciones: async () => {
    set({ loadingReservaciones: true, errorReservaciones: null });
    try {
      const { data } = await apiClient.get<Reservacion[]>('/reservaciones');
      set({ reservaciones: data, loadingReservaciones: false });
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      const msg =
        status === 403
          ? 'No tienes permiso para ver estas reservaciones (403).'
          : 'Error al cargar las reservaciones.';
      set({ errorReservaciones: msg, loadingReservaciones: false });
    }
  },

  cambiarEstadoReservacion: async (id, estadoPago) => {
    await apiClient.patch(`/reservaciones/${id}/estado`, { estadoPago });
    await Promise.all([get().fetchReservaciones(), get().fetchPaquetes()]);
  },
}));