import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plane, AlertCircle } from 'lucide-react';
import { apiClient } from '../api/client';
import { useAuthStore } from '../store/useAuthStore';
import type { User } from '../types';

const loginSchema = z.object({
  email: z.string().email('Ingresa un correo electrónico válido'),
  password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres'),
});

type LoginFormData = z.infer<typeof loginSchema>;

export function LoginPage() {
  const navigate = useNavigate();
  const { setAuth, sessionExpiredMsg } = useAuthStore();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginFormData) => {
    setServerError(null);
    try {
      const { data } = await apiClient.post<{ access_token: string; user: User }>(
        '/auth/login',
        values,
      );
      setAuth(data.access_token, data.user);

      // Redirección según rol
      if (data.user.rol === 'ADMIN') {
        navigate('/paquetes');
      } else if (data.user.rol === 'AGENTE') {
        navigate('/reservaciones');
      } else {
        navigate('/paquetes');
      }
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 429) {
        setServerError('Demasiados intentos. Espera un minuto antes de volver a intentar.');
      } else {
        setServerError('Credenciales incorrectas. Verifica tu correo y contraseña.');
      }
    }
  };

  const fillDemo = (email: string) => {
    setValue('email', email);
    setValue('password', 'Password123!');
  };

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-lg p-8 border border-slate-200">
        <div className="flex flex-col items-center mb-6">
          <div className="bg-sky-900 p-3 rounded-xl text-amber-400 mb-3">
            <Plane className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Viajes Lili</h1>
          <p className="text-sm text-slate-500">Sistema de Reservaciones</p>
        </div>

        {sessionExpiredMsg && (
          <div className="mb-4 p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-800 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{sessionExpiredMsg}</span>
          </div>
        )}

        {serverError && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{serverError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-700 mb-1">
              Correo electrónico
            </label>
            <input
              id="email"
              type="email"
              {...register('email')}
              className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-sky-600 focus:outline-none"
              placeholder="cliente@viajeslili.com"
            />
            {errors.email && (
              <p className="text-xs text-red-600 mt-1">{errors.email.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-slate-700 mb-1">
              Contraseña
            </label>
            <input
              id="password"
              type="password"
              {...register('password')}
              className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-sky-600 focus:outline-none"
              placeholder="••••••••"
            />
            {errors.password && (
              <p className="text-xs text-red-600 mt-1">{errors.password.message}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-sky-900 hover:bg-sky-800 disabled:opacity-50 text-white font-semibold py-2.5 rounded-lg text-sm transition cursor-pointer"
          >
            {isSubmitting ? 'Ingresando...' : 'Iniciar Sesión'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-200">
          <p className="text-xs text-slate-500 font-medium mb-2 text-center">
            Usuarios de prueba rápidos (Password123!):
          </p>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => fillDemo('admin@viajeslili.com')}
              className="text-xs py-1.5 px-2 bg-slate-100 hover:bg-slate-200 rounded font-medium text-slate-700 cursor-pointer"
            >
              Admin
            </button>
            <button
              type="button"
              onClick={() => fillDemo('agente@viajeslili.com')}
              className="text-xs py-1.5 px-2 bg-slate-100 hover:bg-slate-200 rounded font-medium text-slate-700 cursor-pointer"
            >
              Agente
            </button>
            <button
              type="button"
              onClick={() => fillDemo('cliente@viajeslili.com')}
              className="text-xs py-1.5 px-2 bg-slate-100 hover:bg-slate-200 rounded font-medium text-slate-700 cursor-pointer"
            >
              Cliente
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}