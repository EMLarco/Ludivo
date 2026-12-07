import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import { LobbyView } from '../game/Lobby';
import { PodiumView } from '../game/Podium';
import { HostGameView } from '../game/Sandbox';
import { useGameSocket } from '../game/useGameSocket';
import { VotePanel, VoteResult } from '../game/Vote';
import { PlayedGames } from './Reports';
import { Button, Card, ErrorText, Field } from '../ui';

type Question = { id: string; position: number; text: string; options: string[]; correctIndex: number; status: string };
type Session = {
  id: string; topic: string; questionCount: number; difficulty: string; status: string;
  joinCode: string | null; aiSource: string | null; questions: Question[];
};

export function TeacherHome() {
  const navigate = useNavigate();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Session[]>('/sessions', { auth: true }).then(setSessions, (e) => setError(e.message));
  }, []);

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      const s = await api<Session>('/sessions', {
        method: 'POST', auth: true,
        body: { topic: f.get('topic'), questionCount: Number(f.get('questionCount')), difficulty: f.get('difficulty') },
      });
      navigate(`/teacher/sessions/${s.id}`);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="mx-auto mt-4 sm:mt-8 max-w-3xl space-y-6">
      <Card>
        <h1 className="mb-4 text-xl font-bold">Nueva sesión</h1>
        <form onSubmit={create} className="grid gap-3 sm:grid-cols-[1fr_8rem_9rem_auto] sm:items-end">
          <Field label="Tema" name="topic" required minLength={3} maxLength={120} placeholder="Revolución Francesa" />
          <Field label="Preguntas" name="questionCount" type="number" min={1} max={20} defaultValue={5} />
          <label className="text-sm font-medium text-gray-700">Dificultad
            <select name="difficulty" defaultValue="medium" className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2">
              <option value="easy">Fácil</option><option value="medium">Media</option><option value="hard">Difícil</option>
            </select>
          </label>
          <Button>Generar con IA</Button>
        </form>
        <ErrorText error={error} />
      </Card>
      <Card>
        <h2 className="mb-3 font-bold">Mis sesiones</h2>
        {sessions.length === 0 && <p className="text-sm text-gray-500">Aún no tienes sesiones.</p>}
        <ul className="divide-y">
          {sessions.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 py-2">
              <Link className="font-medium text-indigo-600" to={`/teacher/sessions/${s.id}`}>{s.topic}</Link>
              <span className="text-xs text-gray-500">{s.status}</span>
              {s.joinCode && <code className="ml-auto font-mono">{s.joinCode}</code>}
            </li>
          ))}
        </ul>
      </Card>
      <PlayedGames />
    </div>
  );
}

function QuestionEditor({ sessionId, q, editable, onSaved }:
  { sessionId: string; q: Question; editable: boolean; onSaved: (q: Question) => void }) {
  const [draft, setDraft] = useState(q);
  const [error, setError] = useState<string | null>(null);
  const dirty = JSON.stringify(draft) !== JSON.stringify(q);

  async function save(status?: string) {
    try {
      onSaved(await api<Question>(`/sessions/${sessionId}/questions/${q.id}`, {
        method: 'PATCH', auth: true,
        body: { text: draft.text, options: draft.options, correctIndex: draft.correctIndex, ...(status && { status }) },
      }));
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <li className="space-y-2 rounded-xl border p-4">
      <div className="flex items-center gap-2">
        <span className="font-semibold text-gray-500">{q.position + 1}.</span>
        <input aria-label={`Pregunta ${q.position + 1}`} className="flex-1 rounded border px-2 py-1" value={draft.text}
          disabled={!editable} onChange={(e) => setDraft({ ...draft, text: e.target.value })} />
        <span className={`rounded px-2 py-0.5 text-xs ${q.status === 'APPROVED' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
          {q.status === 'APPROVED' ? 'aprobada' : 'pendiente'}
        </span>
      </div>
      {draft.options.map((opt, i) => (
        <label key={i} className="ml-6 flex items-center gap-2 text-sm">
          <input type="radio" name={`correct-${q.id}`} checked={draft.correctIndex === i} disabled={!editable}
            onChange={() => setDraft({ ...draft, correctIndex: i })} aria-label={`Opción ${i + 1} correcta`} />
          <input className="flex-1 rounded border px-2 py-1" value={opt} disabled={!editable} aria-label={`Opción ${i + 1}`}
            onChange={(e) => setDraft({ ...draft, options: draft.options.map((o, j) => (j === i ? e.target.value : o)) })} />
        </label>
      ))}
      {editable && (
        <div className="ml-6 flex gap-2">
          <Button variant="ghost" disabled={!dirty} onClick={() => save()}>Guardar</Button>
          {q.status !== 'APPROVED' && <Button variant="ghost" onClick={() => save('APPROVED')}>Aprobar</Button>}
        </div>
      )}
      <ErrorText error={error} />
    </li>
  );
}

export function SessionEditor() {
  const { id = '' } = useParams();
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => api<Session>(`/sessions/${id}`, { auth: true }).then(setSession, (e) => setError(e.message)), [id]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => { // la IA trabaja en segundo plano (cola ai.generate): sondeo hasta que esté lista
    if (session?.status !== 'GENERATING') return;
    const t = setTimeout(load, 1000);
    return () => clearTimeout(t);
  }, [session, load]);

  async function publish() {
    try {
      setSession(await api<Session>(`/sessions/${id}/publish`, { method: 'POST', auth: true }));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (!session) return <Card className="mx-auto mt-4 sm:mt-8 max-w-3xl"><ErrorText error={error} />Cargando…</Card>;
  return (
    <Card className="mx-auto mt-4 sm:mt-8 max-w-3xl space-y-4">
      <div className="flex items-center gap-3">
        <h1 className="text-xl font-bold">{session.topic}</h1>
        {session.aiSource && <span className="text-xs text-gray-500">preguntas: {session.aiSource === 'openai' ? 'IA (OpenAI)' : 'plantillas (sin IA)'}</span>}
      </div>
      {session.status === 'GENERATING' && <p className="animate-pulse text-gray-500">Generando preguntas con IA…</p>}
      {session.status === 'FAILED' && <p className="text-red-600">La generación falló. Crea la sesión de nuevo.</p>}
      <ul className="space-y-3">
        {session.questions.map((q) => (
          <QuestionEditor key={q.id} sessionId={id} q={q} editable={session.status === 'READY'}
            onSaved={(saved) => setSession({ ...session, questions: session.questions.map((x) => (x.id === saved.id ? saved : x)) })} />
        ))}
      </ul>
      {session.status === 'READY' && <Button onClick={publish}>Publicar (aprueba todas)</Button>}
      {session.joinCode && (
        <div className="flex items-center gap-4 rounded-xl bg-indigo-50 p-4">
          <span>Código de sala</span>
          <code className="font-mono text-3xl font-bold tracking-widest text-indigo-700">{session.joinCode}</code>
          <Link to={`/host/${session.id}`} className="ml-auto"><Button>Abrir sala</Button></Link>
        </div>
      )}
      <ErrorText error={error} />
    </Card>
  );
}

function HostLive({ sessionId, joinCode }: { sessionId: string; joinCode: string }) {
  const { state } = useGameSocket(sessionId);
  const [error, setError] = useState<string | null>(null);

  async function call(path: string, body: unknown) {
    setError(null);
    try {
      await api(`/game/sessions/${sessionId}/${path}`, { method: 'POST', auth: true, body });
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (state.status === 'VOTING' && state.vote) {
    return (
      <>
        <VotePanel vote={state.vote} onFinish={(override) => call('finish-vote', { override })} />
        <ErrorText error={error} />
      </>
    );
  }
  if (state.status === 'PLAYING') return <><VoteResult vote={state.vote} /><HostGameView state={state} /></>;
  if (state.status === 'FINISHED') return <PodiumView state={state} />;
  return (
    <>
      <div className="mb-6 rounded-xl bg-indigo-50 p-4 text-center">
        <p className="text-sm text-gray-600">Entra en <b>{window.location.host}/join</b> con el código</p>
        <code className="font-mono text-4xl font-extrabold tracking-widest sm:text-5xl text-indigo-700">{joinCode}</code>
      </div>
      <LobbyView state={state} subtitle="Esperando jugadores…" />
      <div className="mt-6 flex items-center gap-3">
        <Button onClick={() => call('select-game', { gameType: 'SANDBOX' })} disabled={state.players.length === 0}>Iniciar Sandbox</Button>
        <Button variant="ghost" onClick={() => call('start-vote', {})} disabled={state.players.length === 0}>Que voten el juego</Button>
        <ErrorText error={error} />
      </div>
    </>
  );
}

export function HostRoom() {
  const { sessionId = '' } = useParams();
  const [joinCode, setJoinCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const s = await api<Session>(`/sessions/${sessionId}`, { auth: true });
        if (!s.joinCode) throw new Error('Publica la sesión antes de abrir la sala');
        await api(`/game/preview/${s.joinCode}`); // abre la sala en game-service
        setJoinCode(s.joinCode);
      } catch (err) {
        setError((err as Error).message);
      }
    })();
  }, [sessionId]);

  return (
    <Card className="mx-auto mt-4 sm:mt-8 max-w-3xl">
      <ErrorText error={error} />
      {joinCode && <HostLive sessionId={sessionId} joinCode={joinCode} />}
    </Card>
  );
}
