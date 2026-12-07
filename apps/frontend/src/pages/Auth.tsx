import { FormEvent, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { type Role, type TokenResponse, useAuth } from '../auth';
import { Button, Card, ErrorText, Field } from '../ui';

const home = (role: Role) => (role === 'TEACHER' ? '/teacher' : '/join');

export function LoginPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const setSession = useAuth((s) => s.setSession);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const t = await api<TokenResponse>('/auth/login', { method: 'POST', body: { email: f.get('email'), password: f.get('password') } });
      setSession(t);
      navigate(params.get('next') ?? home(t.user.role));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mx-auto mt-6 sm:mt-12 max-w-sm">
      <h1 className="mb-4 text-xl font-bold">Iniciar sesión</h1>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Email" name="email" type="email" required autoComplete="email" />
        <Field label="Contraseña" name="password" type="password" required autoComplete="current-password" />
        <ErrorText error={error} />
        <Button className="w-full" disabled={busy}>Entrar</Button>
      </form>
      <p className="mt-4 text-sm text-gray-600">¿No tienes cuenta? <Link className="text-indigo-600" to="/register">Regístrate</Link></p>
    </Card>
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const setSession = useAuth((s) => s.setSession);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Invitado que se registra: su guestToken permite traer sus monedas (POST /profile/migrate).
  const [guestToken, setGuestToken] = useState(() => {
    const s = useAuth.getState();
    return s.user?.role === 'GUEST' ? s.accessToken : null;
  });

  async function migrate(token: string) {
    try {
      await api('/profile/migrate', { method: 'POST', auth: true, body: { guestToken: token } });
      setGuestToken(null);
      navigate('/profile?migrated=1');
    } catch (err) {
      setError(`Cuenta creada, pero no se pudieron traer tus monedas: ${(err as Error).message}`);
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const t = await api<TokenResponse>('/auth/register', {
        method: 'POST',
        body: { email: f.get('email'), password: f.get('password'), fullName: f.get('fullName'), role: f.get('role') },
      });
      setSession(t);
      if (guestToken && t.user.role === 'STUDENT') return await migrate(guestToken);
      navigate(params.get('next') ?? home(t.user.role));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mx-auto mt-6 sm:mt-12 max-w-sm">
      <h1 className="mb-4 text-xl font-bold">Crear cuenta</h1>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Nombre" name="fullName" required maxLength={120} defaultValue={params.get('name') ?? ''} />
        <Field label="Email" name="email" type="email" required autoComplete="email" />
        <Field label="Contraseña (mín. 8)" name="password" type="password" required minLength={8} maxLength={72} autoComplete="new-password" />
        <fieldset className="flex gap-4 text-sm">
          <legend className="mb-1 font-medium text-gray-700">Soy</legend>
          <label><input type="radio" name="role" value="STUDENT" defaultChecked /> Estudiante</label>
          <label><input type="radio" name="role" value="TEACHER" /> Docente</label>
        </fieldset>
        <ErrorText error={error} />
        {guestToken && useAuth.getState().user?.role === 'STUDENT' ? (
          <Button type="button" className="w-full" onClick={() => migrate(guestToken)}>Reintentar traer mis monedas</Button>
        ) : (
          <Button className="w-full" disabled={busy}>Registrarme</Button>
        )}
        {guestToken && <p className="text-sm text-gray-500">Tus monedas de invitado pasarán a tu nueva cuenta de estudiante.</p>}
      </form>
    </Card>
  );
}
