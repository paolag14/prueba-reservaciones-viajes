import { useEffect } from 'react';
import { useBookingStore } from '../store/useBookingStore';
import { useAuthStore } from '../store/useAuthStore';
import type { EstadoPago } from '../types';

export function ReservacionesPage() {
  const { user } = useAuthStore();
  const {
    reservaciones,
    loadingReservaciones,
    errorReservaciones,
    fetchReservaciones,
    cambiarEstadoReservacion,
  } = useBookingStore();

  useEffect(() => {
    fetchReservaciones();
  }, [fetchReservaciones]);

  const badgeStyle = (estado: EstadoPago) => {
    if (estado === 'PAGADA') return 'bg-emerald-100 text-emerald-800';
    if (estado === 'CANCELADA') return 'bg-red-100 text-red-800';
    return 'bg-amber-100 text-amber-800';
  };

  const handleEstadoChange = async (id: string, nuevoEstado: EstadoPago) => {
    try {
      await cambiarEstadoReservacion(id, nuevoEstado);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'No se pudo actualizar el estado';
      alert(msg);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">
          {user?.rol === 'CLIENTE' ? 'Mis Reservaciones' : 'Gestión de Reservaciones'}
        </h1>
        <p className="text-sm text-slate-500">
          {user?.rol === 'CLIENTE'
            ? 'Consulta el estado de tus viajes reservados'
            : 'Visualiza todas las reservaciones y actualiza el estado de pago'}
        </p>
      </div>

      {loadingReservaciones ? (
        <div className="text-center py-12 text-slate-500">Cargando reservaciones...</div>
      ) : errorReservaciones ? (
        <div role="alert" className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl">
          {errorReservaciones}
        </div>
      ) : reservaciones.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-xl border border-slate-200">
          <p className="text-slate-600 font-medium">Aún no hay reservaciones registradas.</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-3 px-4">Destino</th>
                {user?.rol !== 'CLIENTE' && <th className="py-3 px-4">Cliente</th>}
                <th className="py-3 px-4">Personas</th>
                <th className="py-3 px-4">Total</th>
                <th className="py-3 px-4">Estado</th>
                {(user?.rol === 'AGENTE' || user?.rol === 'ADMIN') && (
                  <th className="py-3 px-4">Acciones</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {reservaciones.map((res) => (
                <tr key={res.id} className="hover:bg-slate-50">
                  <td className="py-3.5 px-4 font-medium text-slate-900">
                    {res.paquete.destino}
                    <span className="block text-xs text-slate-400">
                      Salida: {res.paquete.fechaInicio.slice(0, 10)}
                    </span>
                  </td>
                  {user?.rol !== 'CLIENTE' && (
                    <td className="py-3.5 px-4 text-slate-700">
                      {res.cliente.nombre}
                      <span className="block text-xs text-slate-400">{res.cliente.email}</span>
                    </td>
                  )}
                  <td className="py-3.5 px-4 text-slate-700">{res.numPersonas}</td>
                  <td className="py-3.5 px-4 font-semibold text-slate-900">
                    ${Number(res.precioTotal).toLocaleString('es-MX')} MXN
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`text-xs font-bold px-2.5 py-1 rounded-full ${badgeStyle(
                        res.estadoPago,
                      )}`}
                    >
                      {res.estadoPago}
                    </span>
                  </td>
                  {(user?.rol === 'AGENTE' || user?.rol === 'ADMIN') && (
                    <td className="py-3.5 px-4">
                      {res.estadoPago !== 'CANCELADA' ? (
                        <div className="flex flex-wrap gap-2">
                          {res.estadoPago === 'PENDIENTE' && (
                            <button
                              onClick={() => handleEstadoChange(res.id, 'PAGADA')}
                              className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 rounded font-medium cursor-pointer"
                            >
                              Marcar Pagada
                            </button>
                          )}
                          <button
                            onClick={() => handleEstadoChange(res.id, 'CANCELADA')}
                            className="text-xs bg-red-100 hover:bg-red-200 text-red-800 px-2.5 py-1 rounded font-medium cursor-pointer"
                          >
                            Cancelar (Devolver cupo)
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Sin acciones</span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}