import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Role = 'TEACHER' | 'STUDENT' | 'GUEST';
export type User = { id: string; email: string | null; fullName: string; role: Role };
export type TokenResponse = { accessToken: string; refreshToken: string; expiresIn: number; user: User };
export type GuestResponse = { guestToken: string; expiresIn: number; guest: User };

type AuthState = {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  setSession: (t: TokenResponse) => void;
  setGuest: (g: GuestResponse) => void;
  clear: () => void;
};

/** Sesión del navegador. El invitado usa su guestToken como access token (sin refresh). */
export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      setSession: (t) => set({ user: t.user, accessToken: t.accessToken, refreshToken: t.refreshToken }),
      setGuest: (g) => set({ user: g.guest, accessToken: g.guestToken, refreshToken: null }),
      clear: () => set({ user: null, accessToken: null, refreshToken: null }),
    }),
    { name: 'ludivo-auth' },
  ),
);
