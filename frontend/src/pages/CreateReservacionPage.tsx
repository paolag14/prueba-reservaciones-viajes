import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { apiClient } from '../api/client';
import { useAuthStore } from '../store/useAuthStore';
import { useBookingStore } from '../store/useBookingStore';
import type { User } from '../types';

const schema = z.object({
  paqueteId: z.string().min(1, 'Selecciona un paquete turístico'),
  numPersonas: z.number({ message: 'Ingresa un número válido' }).int().min(1, 'Mínimo 1 persona'),
  clienteId: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

export function CreateReservacionPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuthStore();
  const { paquetes, fetchPaquetes } = useBookingStore();

  const [clientes, setClientes] = useState<User[]>([]);
  const [apiError, setApiError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      paqueteId: searchParams.get('paqueteId') || '',
      numPersonas: 1,
      clienteId: '',
    },
  });

  useEffect(() => {
    if (paquetes.length === 0) {
      fetchPaquetes();
    }
    if (user?.rol === 'AGENTE') {
      apiClient.get<User[]>('/reservaciones/clientes').then((res) => setClientes(res.data));
    }
  }, [paquetes.length, fetchPaquetes, user?.rol]);

  const selectedPaqueteId = watch('paqueteId');
  const numPersonas = watch('numPersonas') || 0;
  const paqueteSeleccionado = paquetes.find((p) => p.id === selectedPaqueteId);
  const totalCalculado = paqueteSeleccionado
    ? Number(paqueteSeleccionado.precio) * Number(numPersonas)
    : 0;

  const onSubmit = async (values: FormValues) => {
    setApiError(null);
    setSuccessMsg(null);
    try {
      const payload: Record<string, unknown> = {
        paqueteId: values.paqueteId,
        numPersonas: Number(values.numPersonas),
      };
      if (user?.rol === 'AGENTE') {
        if (!values.clienteId) {
          setApiError('Debes seleccionar un cliente para registrar la reservación.');
          return;
        }
        payload.clienteId = values.clienteId;
      }

      await apiClient.post('/reservaciones', payload);
      setSuccessMsg('¡Reservación creada exitosamente! Redirigiendo...');
      await fetchPaquetes();
      setTimeout(() => navigate('/reservaciones'), 1200);
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      const serverMsg = (err as { response?: { data?: { message?: string } } })?.response?.data
        ?.message;

      if (status === 409) {
        setApiError(
          serverMsg || 'No hay cupo suficiente disponible para este paquete (Error 409).',
        );
      } else if (status === 403) {
        setApiError('No tienes permisos para realizar esta reservación (Error 403).');
      } else {
        setApiError(serverMsg || 'Ocurrió un error al procesar la reservación.');
      }
    }
  };

  return (
    <div className="max-w-xl mx-auto px-4 py-8">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
        <h1 className="text-2xl font-bold text-slate-900 mb-1">Nueva Reservación</h1>
        <p className="text-sm text-slate-500 mb-6">
          {user?.rol === 'AGENTE'
            ? 'Registra una reservación a nombre de un cliente'
            : 'Selecciona tu destino y el número de viajeros'}
        </p>

        {apiError && (
          <div
            role="alert"
            className="mb-4 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{apiError}</span>
          </div>
        )}

        {successMsg && (
          <div className="mb-4 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {user?.rol === 'AGENTE' && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Cliente titular
              </label>
              <select
                {...register('clienteId')}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
              >
                <option value="">-- Selecciona un cliente --</option>
                {clientes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre} ({c.email})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="paqueteId" className="block text-sm font-medium text-slate-700 mb-1">
              Paquete turístico
            </label>
            <select
              id="paqueteId"
              {...register('paqueteId')}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
            >
              <option value="">-- Selecciona un paquete --</option>
              {paquetes.map((pkg) => (
                <option key={pkg.id} value={pkg.id}>
                  {pkg.destino} — ${Number(pkg.precio).toLocaleString('es-MX')} MXN ({pkg.cupoDisponible} disponibles)
                </option>
              ))}
            </select>
            {errors.paqueteId && (
              <p className="text-xs text-red-600 mt-1">{errors.paqueteId.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="numPersonas" className="block text-sm font-medium text-slate-700 mb-1">
              Número de personas
            </label>
            <input
              id="numPersonas"
              type="number"
              min={1}
              {...register('numPersonas', { valueAsNumber: true })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
            {errors.numPersonas && (
              <p className="text-xs text-red-600 mt-1">{errors.numPersonas.message}</p>
            )}
          </div>

          {/* Resumen de precio calculado */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500">Total estimado a pagar</p>
              {paqueteSeleccionado && (
                <p className="text-xs text-slate-400">
                  ${Number(paqueteSeleccionado.precio).toLocaleString('es-MX')} × {numPersonas} persona(s)
                </p>
              )}
            </div>
            <p className="text-xl font-bold text-sky-900">
              ${totalCalculado.toLocaleString('es-MX')} MXN
            </p>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-sky-900 hover:bg-sky-800 disabled:opacity-50 text-white font-semibold py-2.5 rounded-lg text-sm transition cursor-pointer"
          >
            {isSubmitting ? 'Procesando reservación...' : 'Confirmar Reservación'}
          </button>
        </form>
      </div>
    </div>
  );
}