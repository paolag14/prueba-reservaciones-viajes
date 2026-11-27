import { Navigate, Outlet } from 'react-router-dom';
import { useAuthStore } from '../store/useAuthStore';
import type { Rol } from '../types';

interface Props {
  allowedRoles?: Rol[];
}

export function ProtectedRoute({ allowedRoles }: Props) {
  const { token, user } = useAuthStore();

  if (!token || !user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.rol)) {
    return (
      <div className="max-w-xl mx-auto mt-12 p-6 bg-red-50 border border-red-200 rounded-xl text-center">
        <h2 className="text-lg font-bold text-red-800">Acceso Denegado (403)</h2>
        <p className="text-sm text-red-700 mt-1">
          Tu rol ({user.rol}) no tiene permisos para acceder a esta sección.
        </p>
      </div>
    );
  }

  return <Outlet />;
}