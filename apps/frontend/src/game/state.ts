import type { Avatar } from '../ui';

export type Player = { id: string; displayName: string; role: string; avatar: Avatar };
export type RankEntry = {
  rank: number; playerId: string; displayName: string; role: string; avatar: Avatar;
  score: number; correct: number; coins?: number; accuracy?: number;
};
export type Question = { index: number; total: number; text: string; options: string[]; timeLimitSeconds: number; endsAt: number };
export type GameEvent = { type: string; payload: any };
export type Vote = {
  options: string[]; endsAt: number; tally: Record<string, number>; myVote: string | null;
  winner: string | null; overridden: boolean;
};

export type GameState = {
  connected: boolean;
  status: 'LOBBY' | 'VOTING' | 'PLAYING' | 'FINISHED';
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
  vote: Vote | null;
  error: string | null;
};

export const initialState: GameState = {
  connected: false, status: 'LOBBY', topic: '', gameType: null, players: [], question: null, answered: 0,
  myAnswer: null, result: null, correctIndex: null, ranking: [], podium: null, vote: null, error: null,
};

const openVote = (p: any): Vote =>
  ({ options: p.options, endsAt: p.endsAt, tally: p.tally ?? {}, myVote: null, winner: null, overridden: false });

const newQuestion = (s: GameState, q: Question): GameState =>
  ({ ...s, question: q, answered: 0, myAnswer: null, result: null, correctIndex: null, error: null });

/** Aplica un evento del servidor (game-service WS). Puro: fácil de testear. */
export function reduce(s: GameState, ev: GameEvent): GameState {
  const p = ev.payload;
  switch (ev.type) {
    case 'lobby.state': {
      const next = { ...s, status: p.status, topic: p.topic, gameType: p.gameType || null, players: p.players ?? [],
        ranking: p.ranking ?? s.ranking, vote: p.vote ? openVote(p.vote) : s.vote };
      return p.question ? newQuestion(next, p.question) : next;
    }
    case 'lobby.player.joined':
      return s.players.some((x) => x.id === p.id) ? s : { ...s, players: [...s.players, p] };
    case 'vote.started':
      return { ...s, status: 'VOTING', vote: openVote(p), error: null };
    case 'vote.tally':
      return s.vote ? { ...s, vote: { ...s.vote, tally: p.tally } } : s;
    case 'vote.finished':
      return s.vote ? { ...s, vote: { ...s.vote, tally: p.tally ?? {}, winner: p.winner, overridden: p.overridden } } : s;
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
