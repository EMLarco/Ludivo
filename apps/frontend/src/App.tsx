import type { ReactNode } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api } from './api';
import { type Role, useAuth } from './auth';
import { LoginPage, RegisterPage } from './pages/Auth';
import JoinPage from './pages/Join';
import PlayPage from './pages/Play';
import ProfilePage from './pages/Profile';
import { ReportPage } from './pages/Reports';
import StatusPage from './pages/Status';
import { HostRoom, SessionEditor, TeacherHome } from './pages/Teacher';
import { Button, Card } from './ui';

function Header() {
  const { user, refreshToken, clear } = useAuth();
  const navigate = useNavigate();
  function logout() {
    if (refreshToken) api('/auth/logout', { method: 'POST', body: { refreshToken } }).catch(() => {});
    clear();
    navigate('/');
  }
  return (
    <header className="flex items-center gap-4 bg-white px-4 py-3 shadow-sm sm:px-6">
      <Link to="/" className="text-xl font-extrabold text-indigo-600">Ludivo</Link>
      <div className="ml-auto flex items-center gap-3 text-sm">
        {user ? (
          <>
            {user.role !== 'TEACHER' && <Link to="/profile" className="text-indigo-600">Mi perfil</Link>}
            <span className="hidden text-gray-600 sm:inline">{user.fullName} · {user.role.toLowerCase()}</span>
            <Button variant="ghost" onClick={logout}>Salir</Button>
          </>
        ) : (
          <Link to="/login" className="text-indigo-600">Iniciar sesión</Link>
        )}
      </div>
    </header>
  );
}

function RequireRole({ role, children }: { role: Role | Role[]; children: ReactNode }) {
  const user = useAuth((s) => s.user);
  const location = useLocation();
  if (!user || ![role].flat().includes(user.role)) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} />;
  return <>{children}</>;
}

function Home() {
  return (
    <Card className="mx-auto mt-16 max-w-md space-y-4 text-center">
      <h1 className="text-3xl font-extrabold">Ludivo</h1>
      <p className="text-gray-600">Aprende jugando: preguntas generadas con IA, en vivo con tu clase.</p>
      <Link to="/join"><Button className="w-full">Unirme con código</Button></Link>
      <Link to="/login" className="block"><Button variant="ghost" className="w-full">Soy docente</Button></Link>
    </Card>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-gray-50">
        <Header />
        <main className="px-4 pb-12">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/join" element={<JoinPage />} />
          <Route path="/play/:sessionId" element={<PlayPage />} />
          <Route path="/profile" element={<RequireRole role={['STUDENT', 'GUEST']}><ProfilePage /></RequireRole>} />
          <Route path="/teacher" element={<RequireRole role="TEACHER"><TeacherHome /></RequireRole>} />
          <Route path="/teacher/sessions/:id" element={<RequireRole role="TEACHER"><SessionEditor /></RequireRole>} />
          <Route path="/teacher/reports/:sessionId" element={<RequireRole role="TEACHER"><ReportPage /></RequireRole>} />
          <Route path="/host/:sessionId" element={<RequireRole role="TEACHER"><HostRoom /></RequireRole>} />
          <Route path="/status" element={<StatusPage />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
