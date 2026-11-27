import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';
import { PaquetesPage } from './pages/PaquetesPage';
import { CreateReservacionPage } from './pages/CreateReservacionPage';
import { ReservacionesPage } from './pages/ReservacionesPage';

export function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-slate-50 text-slate-900">
        <Navbar />
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route element={<ProtectedRoute />}>
            <Route path="/paquetes" element={<PaquetesPage />} />
            <Route path="/reservaciones" element={<ReservacionesPage />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['CLIENTE', 'AGENTE']} />}>
            <Route path="/reservar" element={<CreateReservacionPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/paquetes" replace />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

export default App;