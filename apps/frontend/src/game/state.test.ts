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
