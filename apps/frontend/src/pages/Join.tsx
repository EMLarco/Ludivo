import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { type GuestResponse, useAuth } from '../auth';
import { getProfile, saveAvatar, useCatalog } from '../profile';
import { type Avatar, AvatarBadge, AvatarPicker, AVATAR_COLORS, Button, Card, ErrorText, Field } from '../ui';

type Preview = { sessionId: string; topic: string; questionCount: number; status: string; playerCount: number };

export const normalizeCode = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

export default function JoinPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { user, setGuest } = useAuth();
  const [code, setCode] = useState(normalizeCode(params.get('code') ?? ''));
  const [preview, setPreview] = useState<Preview | null>(null);
  const [name, setName] = useState(user?.role === 'GUEST' ? user.fullName : '');
  const [avatar, setAvatar] = useState<Avatar>({ color: AVATAR_COLORS[1], hat: 'cap' });
  const [owned, setOwned] = useState<string[]>([]);
  const catalog = useCatalog();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isStudent = user?.role === 'STUDENT';

  // El estudiante (o invitado que vuelve) parte de su avatar guardado en profile-service.
  useEffect(() => {
    if (!user || user.role === 'TEACHER') return;
    getProfile().then((p) => { setAvatar(p.avatar); setOwned(p.owned); }, () => {});
  }, [user]);

  async function lookup(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      setPreview(await api<Preview>(`/game/preview/${code}`));
    } catch (err) {
      setPreview(null);
      setError((err as { status?: number }).status === 404 ? 'No existe una sala con ese código' : (err as Error).message);
    }
  }

  async function join(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      // Invitado nuevo (o que cambió de nombre): pide un guestToken a auth-service.
      if (!isStudent && (user?.role !== 'GUEST' || user.fullName !== name.trim())) {
        setGuest(await api<GuestResponse>('/auth/guest', { method: 'POST', body: { displayName: name.trim() } }));
      }
      // profile-service valida el avatar (invitado: solo STARTER) y game-service lo lee de ahí.
      await saveAvatar(avatar).catch((err) => {
        if ((err as { status?: number }).status === 403) throw err;
      });
      const res = await api<{ sessionId: string }>('/game/join', { method: 'POST', auth: true, body: { joinCode: code, avatar } });
      navigate(`/play/${res.sessionId}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (user?.role === 'TEACHER') {
    return (
      <Card className="mx-auto mt-6 sm:mt-12 max-w-md text-center">
        <p>Los docentes no juegan: abre tu sala desde el <Link className="text-indigo-600" to="/teacher">panel docente</Link>.</p>
      </Card>
    );
  }

  return (
    <Card className="mx-auto mt-6 sm:mt-12 max-w-md space-y-5">
      <h1 className="text-xl font-bold">Unirme a una partida</h1>
      <form onSubmit={lookup} className="flex items-end gap-2">
        <div className="flex-1">
          <Field label="Código de sala" value={code} onChange={(e) => setCode(normalizeCode(e.target.value))}
            placeholder="A3F9K2" className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-center font-mono text-2xl tracking-widest" />
        </div>
        <Button disabled={code.length !== 6}>Buscar</Button>
      </form>

      {preview && (
        <form onSubmit={join} className="space-y-4 border-t pt-4">
          <p className="text-gray-700">
            <span className="font-semibold">{preview.topic}</span> · {preview.questionCount} preguntas · {preview.playerCount} en la sala
          </p>
          {isStudent ? (
            <Field label="Tu nombre" value={user!.fullName} disabled />
          ) : (
            <Field label="Tu nombre" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={40} />
          )}
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:gap-6">
            <AvatarBadge avatar={avatar} name={isStudent ? user!.fullName : name || '?'} size={64} />
            <AvatarPicker value={avatar} onChange={setAvatar} catalog={catalog} owned={owned} />
          </div>
          <Button className="w-full" disabled={busy || (!isStudent && name.trim().length < 2)}>Entrar a la sala</Button>
          {!user && (
            <p className="text-center text-sm text-gray-500">
              ¿Tienes cuenta? <Link className="text-indigo-600" to={`/login?next=${encodeURIComponent(`/join?code=${code}`)}`}>Inicia sesión</Link> para guardar tus monedas.
            </p>
          )}
        </form>
      )}
      <ErrorText error={error} />
    </Card>
  );
}
