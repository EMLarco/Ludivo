// Helpers compartidos por los E2E (scripts/e2e*.mjs): gateway REST, WebSocket de sala y RabbitMQ.
export const GATEWAY = process.env.GATEWAY ?? 'http://localhost:8080';
export const API = `${GATEWAY}/api`;
export const WS = GATEWAY.replace(/^http/, 'ws');
export const RABBIT = process.env.RABBIT ?? 'http://localhost:15672';

export const assert = (cond, msg) => { if (!cond) { console.error(`✗ ${msg}`); process.exit(1); } console.log(`✓ ${msg}`); };
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function call(method, path, body, token) {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

// Conexión WS que acumula eventos y permite esperar uno concreto.
export function connect(sessionId, token) {
  const ws = new WebSocket(`${WS}/game/ws?sessionId=${sessionId}&token=${token}`);
  const events = [];
  const waiters = [];
  ws.onmessage = (m) => {
    const ev = JSON.parse(m.data);
    const i = waiters.findIndex((w) => w.type === ev.type);
    if (i >= 0) waiters.splice(i, 1)[0].resolve(ev.payload);
    else events.push(ev);
  };
  const next = (type, ms = 30000) => {
    const i = events.findIndex((e) => e.type === type);
    if (i >= 0) return Promise.resolve(events.splice(i, 1)[0].payload);
    return new Promise((resolve, reject) => {
      waiters.push({ type, resolve });
      setTimeout(() => reject(new Error(`timeout esperando ${type}`)), ms);
    });
  };
  const opened = new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  return { ws, next, opened, send: (type, payload) => ws.send(JSON.stringify({ type, payload })) };
}

export async function queueDepth(name) {
  const res = await fetch(`${RABBIT}/api/queues/%2F/${name}`, {
    headers: { Authorization: 'Basic ' + Buffer.from('eduquest:eduquest').toString('base64') },
  });
  return (await res.json()).messages ?? 0;
}
