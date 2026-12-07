import { useCallback, useEffect, useReducer, useRef } from 'react';
import { api, WS_URL } from '../api';
import { useAuth } from '../auth';
import { type GameEvent, type GameState, initialState, reduce } from './state';

type Action = GameEvent | { type: '$connected'; payload: boolean } | { type: '$answer'; payload: number }
  | { type: '$vote'; payload: string };

function reducer(s: GameState, a: Action): GameState {
  if (a.type === '$connected') return { ...s, connected: a.payload };
  if (a.type === '$answer') return { ...s, myAnswer: a.payload };
  if (a.type === '$vote') return s.vote ? { ...s, vote: { ...s.vote, myVote: a.payload } } : s;
  return reduce(s, a);
}

/** Conecta al WS de la sala y mantiene el estado. Reintenta si se corta, salvo cuando la partida terminó. */
export function useGameSocket(sessionId: string) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const ws = useRef<WebSocket | null>(null);
  const finished = useRef(false);
  finished.current = state.status === 'FINISHED';

  useEffect(() => {
    let closed = false;
    let retry: ReturnType<typeof setTimeout>;

    async function open() {
      // El WS solo valida el token al conectar: /auth/me fuerza el refresh si caducó (no aplica a invitados).
      if (useAuth.getState().refreshToken) await api('/auth/me', { auth: true }).catch(() => {});
      if (closed) return;
      const token = useAuth.getState().accessToken ?? '';
      const sock = new WebSocket(`${WS_URL}/ws?sessionId=${encodeURIComponent(sessionId)}&token=${encodeURIComponent(token)}`);
      ws.current = sock;
      sock.onopen = () => dispatch({ type: '$connected', payload: true });
      sock.onmessage = (m) => dispatch(JSON.parse(m.data));
      sock.onclose = () => {
        dispatch({ type: '$connected', payload: false });
        if (!closed && !finished.current) retry = setTimeout(open, 1000);
      };
    }
    open();
    return () => {
      closed = true;
      clearTimeout(retry);
      ws.current?.close();
    };
  }, [sessionId]);

  // Quien entra o recarga con la partida terminada no recibió game.finished: pide el mismo payload por REST.
  const needsPodium = state.status === 'FINISHED' && !state.podium;
  useEffect(() => {
    if (!needsPodium) return;
    api(`/game/sessions/${sessionId}/podium`).then(
      (payload) => dispatch({ type: 'game.finished', payload }),
      (err) => dispatch({ type: 'error', payload: { message: err.message } }),
    );
  }, [needsPodium, sessionId]);

  const answer = useCallback((questionIndex: number, answerIndex: number) => {
    dispatch({ type: '$answer', payload: answerIndex });
    ws.current?.send(JSON.stringify({ type: 'player.answer', payload: { questionIndex, answerIndex } }));
  }, []);

  const castVote = useCallback((gameType: string) => {
    dispatch({ type: '$vote', payload: gameType });
    ws.current?.send(JSON.stringify({ type: 'player.vote', payload: { gameType } }));
  }, []);

  return { state, answer, castVote };
}
