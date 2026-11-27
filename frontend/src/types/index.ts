export type Rol = 'ADMIN' | 'AGENTE' | 'CLIENTE';
export type EstadoPago = 'PENDIENTE' | 'PAGADA' | 'CANCELADA';

export interface User {
  id: string;
  email: string;
  nombre: string;
  rol: Rol;
}

export interface Paquete {
  id: string;
  destino: string;
  descripcion: string;
  fechaInicio: string;
  fechaFin: string;
  precio: string | number;
  cupoTotal: number;
  cupoDisponible: number;
}

export interface PaquetesResponse {
  data: Paquete[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface Reservacion {
  id: string;
  clienteId: string;
  paqueteId: string;
  numPersonas: number;
  precioTotal: string | number;
  estadoPago: EstadoPago;
  createdAt: string;
  paquete: {
    id: string;
    destino: string;
    fechaInicio: string;
    fechaFin: string;
    precio: string | number;
  };
  cliente: {
    id: string;
    nombre: string;
    email: string;
  };
  creadoPor?: {
    id: string;
    nombre: string;
    rol: Rol;
  };
}