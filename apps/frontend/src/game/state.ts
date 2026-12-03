import type { Avatar } from '../ui';

export type Player = { id: string; displayName: string; role: string; avatar: Avatar };
export type RankEntry = {
  rank: number; playerId: string; displayName: string; role: string; avatar: Avatar;
  score: number; correct: number; coins?: number; accuracy?: number;
};
export type Question = { index: number; total: number; text: string; options: string[]; timeLimitSeconds: number; endsAt: number };
export type GameEvent = { type: string; payload: any };

export type GameState = {
  connected: boolean;
  status: 'LOBBY' | 'PLAYING' | 'FINISHED';
  topic: string;
  gameType: string | null;
  players: Player[];
  question: Question | null;
  answered: number;
  myAnswer: number | null;
  result: { correct: boolean; points: number } | null;
  correctIndex: number | null;
  ranking: RankEntry[];
  podium: RankEntry[] | null;
  error: string | null;
};

export const initialState: GameState = {
  connected: false, status: 'LOBBY', topic: '', gameType: null, players: [], question: null, answered: 0,
  myAnswer: null, result: null, correctIndex: null, ranking: [], podium: null, error: null,
};

const newQuestion = (s: GameState, q: Question): GameState =>
  ({ ...s, question: q, answered: 0, myAnswer: null, result: null, correctIndex: null, error: null });

/** Aplica un evento del servidor (game-service WS). Puro: fácil de testear. */
export function reduce(s: GameState, ev: GameEvent): GameState {
  const p = ev.payload;
  switch (ev.type) {
    case 'lobby.state': {
      const next = { ...s, status: p.status, topic: p.topic, gameType: p.gameType || null, players: p.players ?? [],
        ranking: p.ranking ?? s.ranking };
      return p.question ? newQuestion(next, p.question) : next;
    }
    case 'lobby.player.joined':
      return s.players.some((x) => x.id === p.id) ? s : { ...s, players: [...s.players, p] };
    case 'game.started':
      return { ...s, status: 'PLAYING', gameType: p.gameType };
    case 'question.new':
      return newQuestion(s, p);
    case 'answer.count':
      return p.index === s.question?.index ? { ...s, answered: p.answered } : s;
    case 'answer.result':
      return { ...s, result: { correct: p.correct, points: p.points } };
    case 'question.ended':
      return { ...s, correctIndex: p.correctIndex };
    case 'ranking.updated':
      return { ...s, ranking: p.ranking };
    case 'game.finished':
      return { ...s, status: 'FINISHED', question: null, ranking: p.ranking, podium: p.podium };
    case 'error':
      return { ...s, error: p.message };
    default:
      return s;
  }
}
