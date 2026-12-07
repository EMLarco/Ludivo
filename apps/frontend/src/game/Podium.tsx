import { Link } from 'react-router-dom';
import { useAuth } from '../auth';
import { AvatarBadge, Button } from '../ui';
import { RankingList } from './Sandbox';
import type { GameState } from './state';

const MEDALS = ['🥇', '🥈', '🥉'];

/** Final de la partida, para jugadores y docente: top 3, monedas propias y ranking completo. */
export function PodiumView({ state }: { state: GameState }) {
  const user = useAuth((s) => s.user);
  if (!state.podium) return <p className="text-gray-500">Cargando podio…</p>;
  const mine = state.ranking.find((r) => r.playerId === user?.id);
  return (
    <div className="space-y-6">
      <h1 className="text-center text-2xl font-bold">¡Partida terminada!</h1>
      <ol className="flex flex-wrap justify-center gap-4 sm:gap-8" aria-label="Podio">
        {state.podium.map((r, i) => (
          <li key={r.playerId} className="flex flex-col items-center gap-1">
            <span className="mb-2 text-4xl">{MEDALS[i]}</span>
            <AvatarBadge avatar={r.avatar} name={r.displayName} size={i === 0 ? 72 : 56} />
            <span className="font-mono font-bold">{r.score} pts</span>
          </li>
        ))}
      </ol>
      {mine && <p className="text-center text-lg">Quedaste en el puesto {mine.rank} y ganaste <b>{mine.coins} monedas</b></p>}
      {user?.role === 'GUEST' && (
        <div className="space-y-2 rounded-xl bg-indigo-50 p-4 text-center">
          <p>Con una cuenta guardas las monedas de tus partidas.</p>
          <Link className="inline-block" to={`/register?name=${encodeURIComponent(user.fullName)}`}><Button>Regístrate</Button></Link>
        </div>
      )}
      <RankingList ranking={state.ranking} me={user?.id} />
    </div>
  );
}
