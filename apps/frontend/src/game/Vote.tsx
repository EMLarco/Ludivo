import { useEffect, useState } from 'react';
import { Button } from '../ui';
import type { Vote } from './state';

function SecondsLeft({ endsAt }: { endsAt: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  return <span className="font-mono text-lg font-bold">{Math.max(0, Math.ceil((endsAt - now) / 1000))}s</span>;
}

/** Votación en vivo. Jugador: vota (puede cambiar). Docente: ve el tally, cierra o impone un juego. */
export function VotePanel({ vote, onVote, onFinish }:
  { vote: Vote; onVote?: (g: string) => void; onFinish?: (override?: string) => void }) {
  const total = Object.values(vote.tally).reduce((a, b) => a + b, 0);
  return (
    <div className="space-y-4">
      <div className="flex items-center">
        <h2 className="text-xl font-bold">¿A qué jugamos?</h2>
        <span className="ml-auto text-gray-500">{total} votos · <SecondsLeft endsAt={vote.endsAt} /></span>
      </div>
      <ul className="space-y-2" aria-label="Opciones de juego">
        {vote.options.map((g) => {
          const n = vote.tally[g] ?? 0;
          const mine = vote.myVote === g;
          return (
            <li key={g} className="flex items-center gap-3">
              <button type="button" disabled={!onVote} onClick={() => onVote?.(g)} aria-pressed={mine}
                className={`relative flex-1 overflow-hidden rounded-xl border-2 px-4 py-3 text-left font-semibold
                  ${mine ? 'border-indigo-600' : 'border-gray-200'} ${onVote ? 'hover:border-indigo-400' : 'cursor-default'}`}>
                <span className="absolute inset-y-0 left-0 bg-indigo-100 transition-all" style={{ width: `${total ? (n / total) * 100 : 0}%` }} />
                <span className="relative">{g}{mine && ' ✓'}</span>
                <span className="relative float-right font-mono">{n}</span>
              </button>
              {onFinish && <Button variant="ghost" onClick={() => onFinish(g)}>Imponer</Button>}
            </li>
          );
        })}
      </ul>
      {onFinish && <Button onClick={() => onFinish()}>Cerrar votación</Button>}
    </div>
  );
}

/** Tras la votación: qué juego salió y si el docente lo impuso. */
export function VoteResult({ vote }: { vote: Vote | null }) {
  if (!vote?.winner) return null;
  return (
    <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm">
      {vote.overridden ? <>El docente impuso <b>{vote.winner}</b> sobre la votación.</> : <>Ganó la votación: <b>{vote.winner}</b>.</>}
    </p>
  );
}
