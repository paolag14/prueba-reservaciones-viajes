import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Calendar, Users, DollarSign, Plus, Trash2 } from 'lucide-react';
import { useBookingStore } from '../store/useBookingStore';
import { useAuthStore } from '../store/useAuthStore';
import { apiClient } from '../api/client';

export function PaquetesPage() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const {
    paquetes,
    meta,
    filters,
    loadingPaquetes,
    errorPaquetes,
    setFilters,
    resetFilters,
    fetchPaquetes,
  } = useBookingStore();

  const [showCreate, setShowCreate] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [nuevoPaquete, setNuevoPaquete] = useState({
    destino: '',
    descripcion: '',
    fechaInicio: '',
    fechaFin: '',
    precio: '',
    cupoTotal: '10',
  });

  useEffect(() => {
    fetchPaquetes();
  }, [filters, fetchPaquetes]);

  const handleCreatePaquete = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      await apiClient.post('/paquetes', {
        ...nuevoPaquete,
        precio: Number(nuevoPaquete.precio),
        cupoTotal: Number(nuevoPaquete.cupoTotal),
      });
      setShowCreate(false);
      setNuevoPaquete({
        destino: '',
        descripcion: '',
        fechaInicio: '',
        fechaFin: '',
        precio: '',
        cupoTotal: '10',
      });
      fetchPaquetes();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string | string[] } } })?.response?.data
          ?.message || 'Error al crear paquete';
      setFormError(Array.isArray(msg) ? msg.join(', ') : msg);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('¿Eliminar este paquete turístico?')) return;
    try {
      await apiClient.delete(`/paquetes/${id}`);
      fetchPaquetes();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'No se pudo eliminar el paquete';
      alert(msg);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Paquetes Turísticos</h1>
          <p className="text-sm text-slate-500">Explora destinos disponibles y consulta cupos en tiempo real</p>
        </div>

        {user?.rol === 'ADMIN' && (
          <button
            onClick={() => setShowCreate(!showCreate)}
            className="flex items-center gap-2 bg-sky-900 hover:bg-sky-800 text-white px-4 py-2 rounded-lg text-sm font-medium cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {showCreate ? 'Cerrar formulario' : 'Nuevo Paquete'}
          </button>
        )}
      </div>

      {/* Formulario rápido de creación para ADMIN */}
      {showCreate && user?.rol === 'ADMIN' && (
        <form
          onSubmit={handleCreatePaquete}
          className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm mb-6 grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          <h2 className="md:col-span-3 font-bold text-slate-800">Registrar Nuevo Paquete</h2>
          {formError && (
            <p className="md:col-span-3 text-xs text-red-600 bg-red-50 p-2 rounded">{formError}</p>
          )}
          <input
            required
            placeholder="Destino (ej. Huatulco)"
            value={nuevoPaquete.destino}
            onChange={(e) => setNuevoPaquete({ ...nuevoPaquete, destino: e.target.value })}
            className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
          />
          <input
            required
            type="number"
            min="0"
            step="0.01"
            placeholder="Precio MXN"
            value={nuevoPaquete.precio}
            onChange={(e) => setNuevoPaquete({ ...nuevoPaquete, precio: e.target.value })}
            className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
          />
          <input
            required
            type="number"
            min="1"
            placeholder="Cupo total"
            value={nuevoPaquete.cupoTotal}
            onChange={(e) => setNuevoPaquete({ ...nuevoPaquete, cupoTotal: e.target.value })}
            className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
          />
          <div className="flex flex-col">
            <label className="text-xs text-slate-500 mb-1">Fecha Inicio</label>
            <input
              required
              type="date"
              value={nuevoPaquete.fechaInicio}
              onChange={(e) => setNuevoPaquete({ ...nuevoPaquete, fechaInicio: e.target.value })}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div className="flex flex-col">
            <label className="text-xs text-slate-500 mb-1">Fecha Fin</label>
            <input
              required
              type="date"
              value={nuevoPaquete.fechaFin}
              onChange={(e) => setNuevoPaquete({ ...nuevoPaquete, fechaFin: e.target.value })}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <input
            required
            placeholder="Descripción breve"
            value={nuevoPaquete.descripcion}
            onChange={(e) => setNuevoPaquete({ ...nuevoPaquete, descripcion: e.target.value })}
            className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
          />
          <div className="md:col-span-3 flex justify-end">
            <button
              type="submit"
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2 rounded-lg text-sm font-medium cursor-pointer"
            >
              Guardar Paquete
            </button>
          </div>
        </form>
      )}

      {/* Barra de filtros */}
    <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm mb-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
      <div>
        <label htmlFor="filtro-destino" className="block text-xs font-medium text-slate-600 mb-1">
          Destino
        </label>
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            id="filtro-destino"
            type="text"
            placeholder="Buscar destino..."
            value={filters.destino}
            onChange={(e) => setFilters({ destino: e.target.value })}
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
        </div>
      </div>

      <div>
        <label htmlFor="filtro-desde" className="block text-xs font-medium text-slate-600 mb-1">
          Fecha inicio (desde)
        </label>
        <input
          id="filtro-desde"
          type="date"
          value={filters.fechaDesde}
          onChange={(e) => setFilters({ fechaDesde: e.target.value })}
          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
        />
      </div>

      <div>
        <label htmlFor="filtro-hasta" className="block text-xs font-medium text-slate-600 mb-1">
          Fecha fin (hasta)
        </label>
        <input
          id="filtro-hasta"
          type="date"
          value={filters.fechaHasta}
          onChange={(e) => setFilters({ fechaHasta: e.target.value })}
          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
        />
      </div>

      <div>
        <label htmlFor="filtro-precio" className="block text-xs font-medium text-slate-600 mb-1">
          Precio máximo (MXN)
        </label>
        <input
          id="filtro-precio"
          type="number"
          min="0"
          placeholder="Precio máximo"
          value={filters.precioMax}
          onChange={(e) => setFilters({ precioMax: e.target.value })}
          className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
        />
      </div>

      <button
        onClick={resetFilters}
        className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium rounded-lg px-3 py-2 cursor-pointer h-[38px]"
      >
        Limpiar filtros
      </button>
    </div>

      {/* Estados: Carga, Error, Vacío y Listado */}
      {loadingPaquetes ? (
        <div className="text-center py-12 text-slate-500">Cargando paquetes disponibles...</div>
      ) : errorPaquetes ? (
        <div role="alert" className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl">
          {errorPaquetes}
        </div>
      ) : paquetes.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-xl border border-slate-200">
          <p className="text-slate-600 font-medium">No se encontraron paquetes con esos filtros.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {paquetes.map((pkg) => (
              <div
                key={pkg.id}
                className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <h2 className="text-lg font-bold text-slate-900">{pkg.destino}</h2>
                    <span
                      className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                        pkg.cupoDisponible > 0
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {pkg.cupoDisponible > 0
                        ? `${pkg.cupoDisponible} lugares`
                        : 'Agotado'}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600 mb-4">{pkg.descripcion}</p>
                  <div className="space-y-1.5 text-xs text-slate-500 mb-4">
                    <p className="flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-sky-700" />
                      {pkg.fechaInicio.slice(0, 10)} al {pkg.fechaFin.slice(0, 10)}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-sky-700" />
                      Cupo total: {pkg.cupoTotal} personas
                    </p>
                    <p className="flex items-center gap-1.5 text-base font-bold text-slate-900 pt-1">
                      <DollarSign className="w-4 h-4 text-emerald-600" />
                      ${Number(pkg.precio).toLocaleString('es-MX')} MXN / persona
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                  {(user?.rol === 'CLIENTE' || user?.rol === 'AGENTE') && (
                    <button
                      disabled={pkg.cupoDisponible === 0}
                      onClick={() => navigate(`/reservar?paqueteId=${pkg.id}`)}
                      className="flex-1 bg-sky-900 hover:bg-sky-800 disabled:bg-slate-300 text-white text-sm font-medium py-2 rounded-lg transition cursor-pointer"
                    >
                      Reservar ahora
                    </button>
                  )}
                  {user?.rol === 'ADMIN' && (
                    <button
                      onClick={() => handleDelete(pkg.id)}
                      className="flex items-center justify-center gap-1 w-full bg-red-50 hover:bg-red-100 text-red-700 text-sm font-medium py-2 rounded-lg transition cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      Eliminar paquete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Paginación */}
          {meta.totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 mt-8">
              <button
                disabled={meta.page <= 1}
                onClick={() => setFilters({ page: meta.page - 1 })}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm disabled:opacity-40 cursor-pointer"
              >
                Anterior
              </button>
              <span className="text-sm text-slate-600">
                Página {meta.page} de {meta.totalPages}
              </span>
              <button
                disabled={meta.page >= meta.totalPages}
                onClick={() => setFilters({ page: meta.page + 1 })}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm disabled:opacity-40 cursor-pointer"
              >
                Siguiente
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}