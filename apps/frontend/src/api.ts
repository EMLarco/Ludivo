import { useAuth } from './auth';

export const API = import.meta.env.VITE_API_URL ?? 'http://localhost:8080/api';
export const WS_URL = import.meta.env.VITE_WS_URL ?? 'ws://localhost:8080/game';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type Options = { method?: string; body?: unknown; auth?: boolean };

async function send(path: string, { method = 'GET', body }: Options, token: string | null) {
  return fetch(API + path, {
    method,
    headers: {
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

/** Llama al gateway. Con auth: usa el access token y, si caducó (401), lo renueva una vez y reintenta. */
export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const auth = useAuth.getState();
  let res = await send(path, opts, opts.auth ? auth.accessToken : null);
  if (res.status === 401 && opts.auth && auth.refreshToken) {
    const refreshed = await send('/auth/refresh', { method: 'POST', body: { refreshToken: auth.refreshToken } }, null);
    if (refreshed.ok) {
      useAuth.getState().setSession(await refreshed.json());
      res = await send(path, opts, useAuth.getState().accessToken);
    } else {
      useAuth.getState().clear();
    }
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new ApiError(res.status, data?.message ?? data?.error ?? data?.detail ?? res.statusText);
  return data as T;
}
