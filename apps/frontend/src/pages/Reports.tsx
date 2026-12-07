import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api';
import { Card, ErrorText, Stat } from '../ui';

type Played = { sessionId: string; gameType: string; topic: string; playerCount: number; createdAt: string };
type PlayerRow = {
  playerId: string; displayName: string; score: number; accuracy: number; coinsAwarded: number; coinsPersisted: boolean;
  stats: { rank?: number; correct?: number; role?: string };
};
type Report = {
  sessionId: string; gameType: string; createdAt: string; players: PlayerRow[];
  selection: { mode: string; tally?: Record<string, number>; winner?: string; overridden?: boolean };
  summary: { topic?: string; questionCount?: number };
};

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Dashboard docente: KPIs y partidas jugadas (results-service). */
export function PlayedGames() {
  const [games, setGames] = useState<Played[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<Played[]>('/results/history', { auth: true }).then(setGames, (e) => setError(e.message));
  }, []);
  if (!games) return <Card><ErrorText error={error} />{!error && 'Cargando partidas…'}</Card>;
  const players = games.reduce((n, g) => n + g.playerCount, 0);
  return (
    <Card className="space-y-4">
      <h2 className="font-bold">Partidas jugadas</h2>
      <div className="grid grid-cols-3 gap-3">
        <Stat label="partidas" value={games.length} />
        <Stat label="participaciones" value={players} />
        <Stat label="jugadores / partida" value={games.length ? (players / games.length).toFixed(1) : '—'} />
      </div>
      {games.length === 0 ? <p className="text-sm text-gray-500">Cuando termine una partida aparecerá aquí.</p> : (
        <ul className="divide-y">
          {games.map((g) => (
            <li key={g.sessionId} className="flex flex-wrap items-center gap-3 py-2 text-sm">
              <Link className="font-medium text-indigo-600" to={`/teacher/reports/${g.sessionId}`}>{g.topic || g.sessionId}</Link>
              <span className="text-xs text-gray-500">{g.gameType}</span>
              <span className="ml-auto text-gray-500">{g.playerCount} jugadores · {new Date(g.createdAt).toLocaleString()}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function ReportPage() {
  const { sessionId = '' } = useParams();
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<Report>(`/results/reports/${sessionId}`, { auth: true }).then(setReport, (e) => setError(e.message));
  }, [sessionId]);
  if (!report) return <Card className="mx-auto mt-4 max-w-3xl sm:mt-8"><ErrorText error={error} />{!error && 'Cargando…'}</Card>;

  const n = report.players.length;
  const avgAcc = n ? report.players.reduce((a, p) => a + p.accuracy, 0) / n : 0;
  const sel = report.selection;
  return (
    <Card className="mx-auto mt-4 max-w-3xl space-y-5 sm:mt-8">
      <div>
        <Link to="/teacher" className="text-sm text-indigo-600">← Panel</Link>
        <h1 className="text-xl font-bold">{report.summary.topic || report.sessionId}</h1>
        <p className="text-sm text-gray-500">{report.gameType} · {new Date(report.createdAt).toLocaleString()}</p>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Stat label="jugadores" value={n} />
        <Stat label="preguntas" value={report.summary.questionCount ?? '—'} />
        <Stat label="acierto medio" value={pct(avgAcc)} />
      </div>
      <p className="rounded-lg bg-gray-50 px-3 py-2 text-sm">
        {sel.mode === 'VOTE'
          ? <>Juego elegido por votación ({Object.entries(sel.tally ?? {}).map(([g, v]) => `${g}: ${v}`).join(', ') || 'sin votos'})
              {sel.overridden && <b> — impuesto por el docente</b>}</>
          : 'Juego elegido por el docente'}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-gray-500">
            <tr><th className="py-1">#</th><th>Jugador</th><th className="text-right">Puntos</th><th className="text-right">Acierto</th><th className="text-right">Monedas</th></tr>
          </thead>
          <tbody className="divide-y">
            {report.players.map((p) => (
              <tr key={p.playerId}>
                <td className="py-1.5">{p.stats.rank ?? '—'}</td>
                <td>{p.displayName}{p.stats.role === 'GUEST' && <span className="ml-1 text-xs text-gray-400">invitado</span>}</td>
                <td className="text-right font-mono">{p.score}</td>
                <td className="text-right">{pct(p.accuracy)}</td>
                <td className="text-right">{p.coinsAwarded}{!p.coinsPersisted && <span title="Invitado: se guardan si se registra">*</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
