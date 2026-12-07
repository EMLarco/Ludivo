import { describe, expect, it } from 'vitest';
import { initialState, reduce } from './state';

const ana = { id: 'a', displayName: 'Ana', role: 'GUEST', avatar: { color: '#f00', hat: '' } };
const beto = { ...ana, id: 'b', displayName: 'Beto' };

describe('reduce (lobby)', () => {
  it('lobby.state reemplaza el estado con el snapshot del servidor', () => {
    const s = reduce(initialState, { type: 'lobby.state', payload: { status: 'LOBBY', topic: 'Volcanes', players: [ana] } });
    expect(s).toMatchObject({ status: 'LOBBY', topic: 'Volcanes', players: [ana] });
  });

  it('lobby.player.joined añade una vez (idempotente ante reconexiones)', () => {
    let s = reduce(initialState, { type: 'lobby.state', payload: { status: 'LOBBY', topic: 'x', players: [ana] } });
    s = reduce(s, { type: 'lobby.player.joined', payload: beto });
    s = reduce(s, { type: 'lobby.player.joined', payload: beto });
    expect(s.players.map((p) => p.displayName)).toEqual(['Ana', 'Beto']);
  });

  it('un snapshot a mitad de partida restaura la pregunta activa', () => {
    const q = { index: 2, total: 5, text: '¿?', options: ['a', 'b'], timeLimitSeconds: 20, endsAt: 1 };
    const s = reduce(initialState, { type: 'lobby.state', payload: { status: 'PLAYING', topic: 'x', players: [], question: q } });
    expect(s.question).toEqual(q);
    expect(s.myAnswer).toBeNull();
  });

  it('ignora eventos desconocidos', () => {
    expect(reduce(initialState, { type: 'otro', payload: {} })).toBe(initialState);
  });
});

describe('reduce (partida)', () => {
  const q = (index: number) => ({ index, total: 2, text: '¿?', options: ['a', 'b', 'c'], timeLimitSeconds: 20, endsAt: 0 });
  const play = (...evs: { type: string; payload: any }[]) => evs.reduce(reduce, initialState);

  it('ciclo de una pregunta: nueva -> resultado -> cierre -> ranking', () => {
    const ranking = [{ rank: 1, playerId: 'a', displayName: 'Ana', role: 'GUEST', avatar: ana.avatar, score: 10, correct: 1 }];
    const s = play(
      { type: 'game.started', payload: { gameType: 'SANDBOX' } },
      { type: 'question.new', payload: q(0) },
      { type: 'answer.count', payload: { index: 0, answered: 1 } },
      { type: 'answer.result', payload: { correct: true, points: 10 } },
      { type: 'question.ended', payload: { index: 0, correctIndex: 2 } },
      { type: 'ranking.updated', payload: { ranking } },
    );
    expect(s).toMatchObject({ status: 'PLAYING', answered: 1, result: { correct: true, points: 10 }, correctIndex: 2, ranking });
  });

  it('una pregunta nueva limpia la respuesta y el feedback anteriores', () => {
    const s = play(
      { type: 'question.new', payload: q(0) },
      { type: 'answer.result', payload: { correct: false, points: 0 } },
      { type: 'question.ended', payload: { index: 0, correctIndex: 1 } },
      { type: 'question.new', payload: q(1) },
    );
    expect(s).toMatchObject({ question: q(1), result: null, correctIndex: null, myAnswer: null, answered: 0 });
  });

  it('ignora answer.count de una pregunta anterior', () => {
    const s = play({ type: 'question.new', payload: q(1) }, { type: 'answer.count', payload: { index: 0, answered: 5 } });
    expect(s.answered).toBe(0);
  });

  it('game.finished guarda podio y ranking final', () => {
    const podium = [{ rank: 1, playerId: 'a', displayName: 'Ana', role: 'GUEST', avatar: ana.avatar, score: 20, correct: 2, coins: 30 }];
    const s = play({ type: 'question.new', payload: q(0) }, { type: 'game.finished', payload: { ranking: podium, podium } });
    expect(s).toMatchObject({ status: 'FINISHED', question: null, podium });
  });
});

describe('reduce (votación)', () => {
  const started = reduce(initialState, { type: 'vote.started', payload: { options: ['QUIZ', 'SANDBOX'], endsAt: 9, tally: {} } });

  it('vote.started abre la votación y vote.tally la actualiza en vivo', () => {
    expect(started).toMatchObject({ status: 'VOTING', vote: { options: ['QUIZ', 'SANDBOX'], myVote: null, winner: null } });
    const s = reduce(started, { type: 'vote.tally', payload: { tally: { QUIZ: 2 } } });
    expect(s.vote!.tally).toEqual({ QUIZ: 2 });
  });

  it('vote.finished muestra el ganador y si el docente lo impuso', () => {
    const s = reduce(started, { type: 'vote.finished', payload: { mode: 'VOTE', tally: { QUIZ: 2 }, winner: 'SANDBOX', overridden: true } });
    expect(s.vote).toMatchObject({ winner: 'SANDBOX', overridden: true, tally: { QUIZ: 2 } });
  });

  it('un snapshot en VOTING restaura opciones y tally', () => {
    const s = reduce(initialState, { type: 'lobby.state', payload: { status: 'VOTING', topic: 'x', players: [],
      vote: { options: ['SANDBOX'], endsAt: 5, tally: { SANDBOX: 1 } } } });
    expect(s).toMatchObject({ status: 'VOTING', vote: { options: ['SANDBOX'], tally: { SANDBOX: 1 } } });
  });
});
