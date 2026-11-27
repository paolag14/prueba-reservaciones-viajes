import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Plane, CalendarCheck, PlusCircle, LogOut } from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';

export function Navbar() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();

  if (!user) return null;

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const navLinkClass = (path: string) =>
    `flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition ${
      location.pathname === path
        ? 'bg-sky-700 text-white'
        : 'text-sky-100 hover:bg-sky-800'
    }`;

  return (
    <header className="bg-sky-900 text-white shadow-md">
      <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <Link to="/paquetes" className="flex items-center gap-2 font-bold text-lg tracking-tight">
          <Plane className="w-6 h-6 text-amber-400" />
          <span>Viajes Lili</span>
        </Link>

        <nav className="flex flex-wrap items-center gap-2">
          <Link to="/paquetes" className={navLinkClass('/paquetes')}>
            Paquetes
          </Link>

          {(user.rol === 'CLIENTE' || user.rol === 'AGENTE') && (
            <Link to="/reservar" className={navLinkClass('/reservar')}>
              <PlusCircle className="w-4 h-4" />
              Nueva Reservación
            </Link>
          )}

          <Link to="/reservaciones" className={navLinkClass('/reservaciones')}>
            <CalendarCheck className="w-4 h-4" />
            {user.rol === 'CLIENTE' ? 'Mis Reservaciones' : 'Reservaciones'}
          </Link>
        </nav>

        <div className="flex items-center gap-3">
          <div className="text-right hidden sm:block">
            <p className="text-xs font-semibold">{user.nombre}</p>
            <span className="inline-block text-[10px] uppercase tracking-wider bg-amber-400 text-sky-950 font-bold px-2 py-0.5 rounded">
              {user.rol}
            </span>
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center gap-1 bg-sky-800 hover:bg-red-600 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Salir
          </button>
        </div>
      </div>
    </header>
  );
}