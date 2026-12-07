import { useEffect, useState } from 'react';
import { api } from './api';
import type { Avatar, Cosmetic } from './ui';

export type Profile = { id: string; displayName: string; isGuest: boolean; avatar: Avatar; coins: number; owned: string[] };

/** Catálogo de cosméticos (público). Si profile-service no responde, queda vacío y el editor se oculta. */
export function useCatalog() {
  const [catalog, setCatalog] = useState<Cosmetic[]>([]);
  useEffect(() => {
    api<Cosmetic[]>('/profile/cosmetics').then(setCatalog, () => {});
  }, []);
  return catalog;
}

export const getProfile = () => api<Profile>('/profile/me', { auth: true });
export const saveAvatar = (avatar: Avatar) => api<Profile>('/profile/me', { method: 'PATCH', auth: true, body: { avatar } });

export type HistoryRow = {
  sessionId: string; gameType: string; topic: string; score: number; rank: number; accuracy: number; coinsAwarded: number; createdAt: string;
};

/** Resumen del historial del estudiante (results-service). */
export function playerStats(h: HistoryRow[]) {
  const n = h.length;
  return {
    games: n,
    wins: h.filter((r) => r.rank === 1).length,
    best: n ? Math.max(...h.map((r) => r.score)) : 0,
    accuracy: n ? h.reduce((a, r) => a + r.accuracy, 0) / n : 0,
    coinsEarned: h.reduce((a, r) => a + r.coinsAwarded, 0),
  };
}
