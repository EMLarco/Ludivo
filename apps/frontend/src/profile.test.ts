import { describe, expect, it } from 'vitest';
import { playerStats } from './profile';

const row = (rank: number, score: number, accuracy: number, coinsAwarded: number) =>
  ({ sessionId: String(rank + score), gameType: 'SANDBOX', topic: 't', score, rank, accuracy, coinsAwarded, createdAt: '' });

describe('playerStats', () => {
  it('resume partidas, victorias, acierto medio y monedas', () => {
    expect(playerStats([row(1, 50, 1, 45), row(3, 10, 0.2, 5)]))
      .toEqual({ games: 2, wins: 1, best: 50, accuracy: 0.6, coinsEarned: 50 });
  });
  it('sin historial no divide por cero', () => {
    expect(playerStats([])).toEqual({ games: 0, wins: 0, best: 0, accuracy: 0, coinsEarned: 0 });
  });
});
