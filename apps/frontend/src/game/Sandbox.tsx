import { useEffect, useState } from 'react';
import type { GameState, Question, RankEntry } from './state';

const OPTION_COLORS = ['bg-rose-500', 'bg-sky-500', 'bg-amber-500', 'bg-emerald-500'];

/** Cuenta atrás. Usa el endsAt del servidor, acotado por el límite desde que llegó (por si los relojes difieren). */
export function Timer({ question, stopped }: { question: Question; stopped: boolean }) {
  const [deadline] = useState(() => Math.min(question.endsAt, Date.now() + question.timeLimitSeconds * 1000));
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (stopped) return;
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [stopped]);
  const left = Math.max(0, deadline - now);
  const pct = (left / (question.timeLimitSeconds * 1000)) * 100;
  return (
    <div className="flex items-center gap-3" aria-label="Tiempo restante">
      <div className="h-2 flex-1 overflow-hidden rounded bg-gray-200">
        <div className={`h-full transition-all ${pct < 25 ? 'bg-red-500' : 'bg-indigo-500'}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="w-8 text-right font-mono text-lg font-bold">{Math.ceil(left / 1000)}</span>
    </div>
  );
}

export function RankingList({ ranking, me }: { ranking: RankEntry[]; me?: string }) {
  if (ranking.length === 0) return null;
  return (
    <ol className="space-y-1" aria-label="Ranking">
      {ranking.map((r) => (
        <li key={r.playerId}
          className={`flex items-center gap-3 rounded-lg px-3 py-1.5 ${r.playerId === me ? 'bg-indigo-50 font-semibold' : ''}`}>
          <span className="w-6 text-gray-500">{r.rank}.</span>
          <span className="h-4 w-4 rounded-full" style={{ background: r.avatar?.color }} />
          <span className="flex-1 truncate">{r.displayName}</span>
          <span className="font-mono">{r.score} pts</span>
        </li>
      ))}
    </ol>
  );
}

function QuestionHeader({ q }: { q: Question }) {
  return (
    <>
      <p className="text-sm text-gray-500">Pregunta {q.index + 1} de {q.total}</p>
      <h2 className="text-2xl font-bold">{q.text}</h2>
    </>
  );
}

/** Vista del jugador: elegir opción, feedback inmediato y respuesta correcta al cerrar la pregunta. */
export function SandboxRenderer({ state, me, onAnswer }:
  { state: GameState; me?: string; onAnswer: (questionIndex: number, answerIndex: number) => void }) {
  const q = state.question;
  if (!q) return <p className="text-gray-500">Preparando la siguiente pregunta…</p>;
  const closed = state.correctIndex !== null;
  const locked = state.myAnswer !== null || closed;

  return (
    <div className="space-y-5">
      <QuestionHeader q={q} />
      <Timer key={q.index} question={q} stopped={closed} />
      <div className="grid gap-3 sm:grid-cols-2">
        {q.options.map((opt, i) => {
          const isCorrect = closed && i === state.correctIndex;
          const mine = state.myAnswer === i;
          return (
            <button key={i} disabled={locked} onClick={() => onAnswer(q.index, i)}
              className={`rounded-xl p-4 text-left text-lg font-semibold text-white transition ${OPTION_COLORS[i % 4]}
                ${locked && !mine && !isCorrect ? 'opacity-40' : ''} ${mine ? 'ring-4 ring-gray-900' : ''} ${isCorrect ? 'ring-4 ring-green-400' : ''}`}>
              {opt}{isCorrect && ' ✓'}
            </button>
          );
        })}
      </div>
      <div aria-live="polite" className="min-h-8 text-center text-xl font-bold">
        {state.result && (state.result.correct
          ? <span className="text-green-600">¡Correcto! +{state.result.points} pts</span>
          : <span className="text-red-600">Incorrecto</span>)}
        {!state.result && closed && <span className="text-gray-500">Se acabó el tiempo</span>}
        {!state.result && !closed && state.myAnswer !== null && <span className="text-gray-500">Respuesta enviada…</span>}
      </div>
      <RankingList ranking={state.ranking} me={me} />
    </div>
  );
}

/** Vista del docente: la pregunta, cuántos respondieron y el ranking en vivo. */
export function HostGameView({ state }: { state: GameState }) {
  const q = state.question;
  return (
    <div className="space-y-5">
      {q ? (
        <>
          <QuestionHeader q={q} />
          <Timer key={q.index} question={q} stopped={state.correctIndex !== null} />
          <ul className="grid gap-2 sm:grid-cols-2">
            {q.options.map((opt, i) => (
              <li key={i} className={`rounded-lg border p-3 ${state.correctIndex === i ? 'border-green-500 bg-green-50 font-bold' : ''}`}>{opt}</li>
            ))}
          </ul>
          <p className="text-gray-600">{state.answered} de {state.players.length} respondieron</p>
        </>
      ) : <p className="text-gray-500">Preparando la siguiente pregunta…</p>}
      <RankingList ranking={state.ranking} />
    </div>
  );
}
