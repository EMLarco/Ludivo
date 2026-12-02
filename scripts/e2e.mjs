// E2E de la demo del AVANCE contra el stack levantado (`make up`), vía gateway.
// Docente crea sesión -> IA/fallback -> publica -> 2 invitados se unen -> lobby en vivo por WS
// -> Sandbox (AnaPro y Carla aciertan, Betty falla; empate -> gana quien llegó antes) -> podio -> game.finished en RabbitMQ.
// Uso: node scripts/e2e.mjs   (Node >= 22: fetch y WebSocket nativos)
const GATEWAY = process.env.GATEWAY ?? 'http://localhost:8080';
const API = `${GATEWAY}/api`;
const WS = GATEWAY.replace(/^http/, 'ws');
const RABBIT = process.env.RABBIT ?? 'http://localhost:15672';

const assert = (cond, msg) => { if (!cond) { console.error(`✗ ${msg}`); process.exit(1); } console.log(`✓ ${msg}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(method, path, body, token) {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

// Conexión WS que acumula eventos y permite esperar uno concreto.
function connect(sessionId, token) {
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

async function queueDepth(name) {
  const res = await fetch(`${RABBIT}/api/queues/%2F/${name}`, {
    headers: { Authorization: 'Basic ' + Buffer.from('eduquest:eduquest').toString('base64') },
  });
  return (await res.json()).messages ?? 0;
}

// 1. Docente
const email = `profe+${Date.now()}@ludivo.dev`;
const reg = await call('POST', '/auth/register', { email, password: 'secreto123', fullName: 'Profe Demo', role: 'TEACHER' });
assert(reg.status === 201, 'docente registrado (auth-service, Java)');
const teacher = reg.body.accessToken;

// 2. Sesión + IA
const created = await call('POST', '/sessions', { topic: 'Revolución Francesa', questionCount: 5 }, teacher);
assert(created.status === 202, 'sesión creada, trabajo ai.generate encolado (question-service, Python)');
let session;
for (let i = 0; i < 50; i++) {
  session = (await call('GET', `/sessions/${created.body.id}`, null, teacher)).body;
  if (session.status === 'READY') break;
  await sleep(200);
}
assert(session.status === 'READY' && session.questions.length === 5, `5 preguntas generadas (origen: ${session.aiSource})`);
const published = (await call('POST', `/sessions/${session.id}/publish`, null, teacher)).body;
assert(/^[A-Z0-9]{6}$/.test(published.joinCode), `sesión publicada, joinCode ${published.joinCode}`);
const correct = published.questions.map((q) => q.correctIndex);

// 3. Dos invitados se unen; el lobby se ve en vivo
const preview = await call('GET', `/game/preview/${published.joinCode}`);
assert(preview.status === 200 && preview.body.status === 'LOBBY', 'preview de la sala (game-service, Go -> question gRPC)');
const host = connect(session.id, teacher);
const guests = {};
for (const name of ['AnaPro', 'Betty']) {
  const g = await call('POST', '/auth/guest', { displayName: name });
  const j = await call('POST', '/game/join', { joinCode: published.joinCode, avatar: { color: '#f59e0b', hat: 'crown' } }, g.body.guestToken);
  assert(j.status === 200, `${name} se une como invitado`);
  guests[name] = connect(session.id, g.body.guestToken);
}
await Promise.all([host.opened, ...Object.values(guests).map((c) => c.opened)]);
const t0 = performance.now();
await host.next('lobby.state');
const late = await call('POST', '/auth/guest', { displayName: 'Carla' });
await call('POST', '/game/join', { joinCode: published.joinCode }, late.body.guestToken);
let seen;
do seen = await guests.AnaPro.next('lobby.player.joined'); while (seen.displayName !== 'Carla');
const ms = performance.now() - t0;
assert(seen.displayName === 'Carla' && ms < 500, `AnaPro ve llegar a Carla por WebSocket en ${ms.toFixed(0)} ms (<500)`);

// 4. Partida Sandbox
const started = await call('POST', `/game/sessions/${session.id}/select-game`, { gameType: 'SANDBOX' }, teacher);
assert(started.status === 202, 'docente inicia Sandbox (select-game)');
const carla = connect(session.id, late.body.guestToken);
await carla.opened;
for (let i = 0; i < correct.length; i++) {
  const q = await guests.AnaPro.next('question.new');
  assert(q.index === i && q.correctIndex === undefined, `pregunta ${i + 1}/${q.total} recibida (sin filtrar la respuesta)`);
  guests.AnaPro.send('player.answer', { questionIndex: i, answerIndex: correct[i] });
  guests.Betty.send('player.answer', { questionIndex: i, answerIndex: (correct[i] + 1) % q.options.length });
  carla.send('player.answer', { questionIndex: i, answerIndex: correct[i] });
  const r = await guests.AnaPro.next('answer.result');
  assert(r.correct && r.points === 10, `AnaPro acierta: +${r.points} pts`);
  const ranking = (await host.next('ranking.updated')).ranking;
  assert(ranking[0].displayName === 'AnaPro', `ranking en vivo: ${ranking.map((p) => `${p.displayName} ${p.score}`).join(', ')}`);
}

// 5. Podio + evento
const finished = await host.next('game.finished');
const podium = finished.podium.map((p) => `${p.rank}. ${p.displayName} ${p.score} pts +${p.coins} monedas`);
assert(finished.podium.length === 3 && finished.podium[2].displayName === 'Betty', `podio: ${podium.join(' | ')}`);
const rest = await call('GET', `/game/sessions/${session.id}/podium`);
assert(rest.status === 200 && rest.body.podium.length === 3, 'podio disponible por REST');
let depth = 0;
for (let i = 0; i < 20 && depth === 0; i++) { depth = await queueDepth('game.finished.results'); await sleep(200); }
assert(depth > 0, `game.finished publicado en RabbitMQ (cola game.finished.results: ${depth} mensajes)`);

for (const c of [host, carla, ...Object.values(guests)]) c.ws.close();
console.log(`\nOK — traza en Jaeger: http://localhost:16686/search?service=game-service`);
