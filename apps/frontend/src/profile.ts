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
