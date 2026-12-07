import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { getProfile, type HistoryRow, playerStats, type Profile, saveAvatar, useCatalog } from '../profile';
import { type Avatar, AvatarBadge, AvatarPicker, Button, Card, type Cosmetic, ErrorText, Stat } from '../ui';


export default function ProfilePage() {
  const user = useAuth((s) => s.user)!;
  const [params] = useSearchParams();
  const catalog = useCatalog();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [avatar, setAvatar] = useState<Avatar | null>(null);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const isStudent = user.role === 'STUDENT';

  useEffect(() => {
    getProfile().then((p) => { setProfile(p); setAvatar(p.avatar); }, (e) => setError(e.message));
    if (isStudent) api<HistoryRow[]>('/results/history', { auth: true }).then(setHistory, () => {});
  }, [isStudent]);

  async function run(fn: () => Promise<Profile>) {
    setError(null);
    setSaved(false);
    try {
      const p = await fn();
      setProfile(p);
      setAvatar(p.avatar);
      setSaved(true);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const unlock = (c: Cosmetic) => run(() => api<Profile>(`/profile/me/cosmetics/${encodeURIComponent(c.id)}/unlock`, { method: 'POST', auth: true }));

  if (!profile || !avatar) return <Card className="mx-auto mt-6 sm:mt-12 max-w-2xl"><ErrorText error={error} />Cargando…</Card>;
  return (
    <div className="mx-auto mt-6 sm:mt-12 max-w-2xl space-y-6">
      {params.get('migrated') && (
        <p className="rounded-xl bg-green-50 p-4 text-center">¡Cuenta creada! Tus monedas de invitado ya están en tu perfil.</p>
      )}
      <Card className="space-y-5">
        <div className="flex items-center gap-6">
          <AvatarBadge avatar={avatar} name={profile.displayName || user.fullName} size={80} />
          <div>
            <p className="text-3xl font-extrabold text-amber-500">🪙 {profile.coins}</p>
            <p className="text-sm text-gray-500">monedas</p>
          </div>
        </div>
        <AvatarPicker value={avatar} onChange={setAvatar} catalog={catalog} owned={profile.owned} onUnlock={isStudent ? unlock : undefined} />
        <div className="flex items-center gap-3">
          <Button onClick={() => run(() => saveAvatar(avatar))}>Guardar avatar</Button>
          {saved && <span className="text-sm text-green-600">Guardado</span>}
          <ErrorText error={error} />
        </div>
        {!isStudent && (
          <div className="rounded-xl bg-indigo-50 p-4 text-center">
            <p className="mb-2">Eres invitado: los cosméticos premium y guardar tus monedas requieren cuenta.</p>
            <Link to={`/register?name=${encodeURIComponent(user.fullName)}`}><Button>Regístrate y conserva tus monedas</Button></Link>
          </div>
        )}
      </Card>
      {isStudent && (
        <Card>
          <h2 className="mb-3 text-lg font-bold">Mis estadísticas</h2>
          {(() => {
            const st = playerStats(history);
            return (
              <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Stat label="partidas" value={st.games} />
                <Stat label="victorias" value={st.wins} />
                <Stat label="acierto medio" value={`${Math.round(st.accuracy * 100)}%`} />
                <Stat label="monedas ganadas" value={st.coinsEarned} />
              </div>
            );
          })()}
          <h2 className="mb-3 text-lg font-bold">Historial</h2>
          {history.length === 0 ? <p className="text-gray-500">Aún no has jugado partidas.</p> : (
            <ul className="divide-y" aria-label="Historial de partidas">
              {history.map((h) => (
                <li key={h.sessionId} className="flex items-center gap-3 py-2 text-sm">
                  <span className="flex-1 truncate">{h.topic || h.gameType}</span>
                  <span className="hidden text-gray-500 sm:inline">{new Date(h.createdAt).toLocaleDateString()}</span>
                  <span className="w-10 text-right">#{h.rank}</span>
                  <span className="w-16 text-right font-mono">{h.score} pts</span>
                  <span className="w-14 text-right text-amber-600">+{h.coinsAwarded}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
