import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { useAuth } from './auth';
import { normalizeCode } from './pages/Join';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

afterEach(() => {
  vi.unstubAllGlobals();
  useAuth.getState().clear();
});

describe('api', () => {
  it('renueva el access token una vez ante un 401 y reintenta', async () => {
    useAuth.setState({ accessToken: 'viejo', refreshToken: 'r1', user: null });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json(401, { message: 'expirado' }))
      .mockResolvedValueOnce(json(200, { accessToken: 'nuevo', refreshToken: 'r2', expiresIn: 900,
        user: { id: 'u', email: 'a@b.c', fullName: 'Ana', role: 'STUDENT' } }))
      .mockResolvedValueOnce(json(200, { ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(api('/sessions', { auth: true })).resolves.toEqual({ ok: true });
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/auth\/refresh$/);
    expect(fetchMock.mock.calls[2][1].headers.Authorization).toBe('Bearer nuevo');
    expect(useAuth.getState().refreshToken).toBe('r2');
  });

  it('cierra la sesión si el refresh también falla', async () => {
    useAuth.setState({ accessToken: 'viejo', refreshToken: 'revocado', user: null });
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(json(401, {}))
      .mockResolvedValueOnce(json(401, { message: 'revocado' })));
    await expect(api('/sessions', { auth: true })).rejects.toMatchObject({ status: 401 });
    expect(useAuth.getState().accessToken).toBeNull();
  });

  it('expone el mensaje de error del backend', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(json(409, { message: 'email ya registrado' })));
    await expect(api('/auth/register', { method: 'POST', body: {} })).rejects.toThrow('email ya registrado');
  });
});

describe('normalizeCode', () => {
  it('mayúsculas, solo alfanumérico, 6 caracteres', () => {
    expect(normalizeCode(' a3f-9k2xyz')).toBe('A3F9K2');
  });
});
