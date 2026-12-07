// E2E de Fase 2 (ecosistema) contra el stack levantado (`make up`), vía gateway.
// Perfil + cosméticos (Node) -> votación (Go) -> partida -> game.finished -> monedas (Node) + reporte (C#)
// -> migración invitado -> estudiante (atómica) -> desbloqueo premium -> traza Go -> Java -> Node -> C# en Jaeger.
// Uso: node scripts/e2e-fase2.mjs   (Node >= 22)
import { assert, call, connect, sleep } from './lib.mjs';

const JAEGER = process.env.JAEGER ?? 'http://localhost:16686';
const stamp = Date.now();
const register = (who, role) =>
  call('POST', '/auth/register', { email: `${who}+${stamp}@ludivo.dev`, password: 'secreto123', fullName: who, role });
async function until(fn, ms = 10000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(250)) {
    const v = await fn();
    if (v) return v;
  }
  return null;
}

// 1. Docente publica una sesión
const teacher = (await register('Profe', 'TEACHER')).body.accessToken;
const created = await call('POST', '/sessions', { topic: 'Sistema Solar', questionCount: 5 }, teacher);
const session = await until(async () => {
  const s = (await call('GET', `/sessions/${created.body.id}`, null, teacher)).body;
  return s.status === 'READY' && s;
});
const published = (await call('POST', `/sessions/${session.id}/publish`, null, teacher)).body;
assert(/^[A-Z0-9]{6}$/.test(published.joinCode), `sesión publicada (${published.joinCode})`);
const correct = published.questions.map((q) => q.correctIndex);

// 2. Perfiles y cosméticos (profile-service, Node)
const ana = (await register('Ana', 'STUDENT')).body.accessToken;
const me = await call('GET', '/profile/me', null, ana);
assert(me.status === 200 && me.body.coins === 0 && !me.body.isGuest, 'perfil de Ana creado en su primera visita');
assert((await call('PATCH', '/profile/me', { avatar: { color: '#10b981', hat: 'crown' } }, ana)).status === 403,
  'premium bloqueado sin desbloquear');
const patched = await call('PATCH', '/profile/me', { avatar: { color: '#10b981', hat: 'cap', glasses: 'classic' } }, ana);
assert(patched.status === 200 && (await call('GET', '/profile/me', null, ana)).body.avatar.hat === 'cap', 'avatar STARTER persiste');

const guest = (await call('POST', '/auth/guest', { displayName: 'Beto' })).body;
const beto = guest.guestToken;
assert((await call('PATCH', '/profile/me', { avatar: { color: '#ef4444', hat: 'tophat' } }, beto)).status === 403,
  'invitado: solo cosméticos STARTER');
assert((await call('PATCH', '/profile/me', { avatar: { color: '#ef4444', hat: 'party' } }, beto)).status === 200,
  'invitado guarda un avatar STARTER');

// 3. Lobby: game-service lee el avatar de profile-service por gRPC
for (const tok of [ana, beto]) {
  const j = await call('POST', '/game/join', { joinCode: published.joinCode, avatar: { color: '#000000', hat: 'crown' } }, tok);
  assert(j.status === 200, `${j.body.player.displayName} se une con avatar de su perfil (${j.body.player.avatar.hat})`);
  assert(j.body.player.avatar.hat !== 'crown', 'el avatar del body no se salta las reglas de cosméticos');
}
const host = connect(session.id, teacher); // la sala existe desde el primer join
const [wsAna, wsBeto] = [connect(session.id, ana), connect(session.id, beto)];
await Promise.all([host.opened, wsAna.opened, wsBeto.opened]);

// 4. Votación (Go)
assert((await call('POST', `/game/sessions/${session.id}/start-vote`, {}, ana)).status === 403, 'un estudiante no abre la votación');
assert((await call('POST', `/game/sessions/${session.id}/start-vote`, { durationSeconds: 30 }, teacher)).status === 202,
  'docente abre la votación');
const options = (await wsAna.next('vote.started')).options;
assert(options.includes('SANDBOX'), `opciones: ${options.join(', ')}`);
wsAna.send('player.vote', { gameType: 'SANDBOX' });
await host.next('vote.tally');
wsAna.send('player.vote', { gameType: 'SANDBOX' }); // re-votar reemplaza, no suma
let tally = (await host.next('vote.tally')).tally;
assert(tally.SANDBOX === 1, `voto de Ana es upsert (tally ${JSON.stringify(tally)})`);
wsBeto.send('player.vote', { gameType: 'SANDBOX' });
tally = (await host.next('vote.tally')).tally;
assert(tally.SANDBOX === 2, `tally en vivo: ${JSON.stringify(tally)}`);
assert((await call('POST', `/game/sessions/${session.id}/finish-vote`, { override: 'NOPE' }, teacher)).status === 422,
  'override a un juego fuera de la votación: 422');
assert((await call('POST', `/game/sessions/${session.id}/finish-vote`, { override: 'SANDBOX' }, teacher)).status === 202,
  'docente cierra la votación (override)');
const fin = await wsBeto.next('vote.finished');
assert(fin.winner === 'SANDBOX' && fin.mode === 'VOTE', `vote.finished: ${JSON.stringify(fin)}`);

// 5. Partida: Ana acierta todo, Beto falla todo
for (let i = 0; i < correct.length; i++) {
  const q = await wsAna.next('question.new');
  wsAna.send('player.answer', { questionIndex: i, answerIndex: correct[i] });
  wsBeto.send('player.answer', { questionIndex: i, answerIndex: (correct[i] + 1) % q.options.length });
  await host.next('ranking.updated');
}
const finished = await host.next('game.finished');
const coins = Object.fromEntries(finished.ranking.map((r) => [r.displayName, r.coins]));
assert(coins.Ana > coins.Beto, `podio: ${finished.ranking.map((r) => `${r.displayName} +${r.coins}`).join(', ')}`);
for (const c of [host, wsAna, wsBeto]) c.ws.close();

// 6. game.finished -> profile-service (monedas) y results-service (reporte)
const anaCoins = await until(async () => (await call('GET', '/profile/me', null, ana)).body.coins === coins.Ana);
assert(anaCoins, `monedas de Ana acreditadas por RabbitMQ (${coins.Ana})`);
assert(await until(async () => (await call('GET', '/profile/me', null, beto)).body.coins === coins.Beto),
  `monedas de Beto (invitado) guardadas en su perfil de invitado (${coins.Beto})`);
const history = await until(async () => {
  const h = (await call('GET', '/results/history', null, ana)).body;
  return h?.length && h;
});
assert(history?.[0].sessionId === session.id && history[0].rank === 1, 'historial de Ana en results-service (C#)');
const report = (await call('GET', `/results/reports/${session.id}`, null, teacher)).body;
assert(report.selection.mode === 'VOTE' && report.players.length === 2, `reporte del docente: selección ${JSON.stringify(report.selection)}`);

// 7. Migración invitado -> estudiante
const betoStudent = (await register('Beto', 'STUDENT')).body.accessToken;
const migrated = await call('POST', '/profile/migrate', { guestToken: beto }, betoStudent);
assert(migrated.status === 201 || migrated.status === 200, 'migración invitado -> estudiante');
assert(migrated.body.coins === coins.Beto, `monedas persistidas en la cuenta nueva (${migrated.body.coins})`);
assert((await call('GET', '/profile/me', null, beto)).body.coins === 0, 'el perfil de invitado queda vacío');
assert((await call('POST', '/profile/migrate', { guestToken: beto }, betoStudent)).status === 409, 'migrar dos veces: 409');

// 8. Desbloqueo premium con monedas
const unlocked = await call('POST', '/profile/me/cosmetics/hat:grad/unlock', null, ana);
assert(unlocked.status === 201 && unlocked.body.coins === coins.Ana - 30 && unlocked.body.owned.includes('hat:grad'),
  `Ana desbloquea 🎓 (quedan ${unlocked.body.coins})`);
assert((await call('PATCH', '/profile/me', { avatar: { color: '#10b981', hat: 'grad' } }, ana)).status === 200, 'y ya puede usarlo');

// 9. Traza distribuida en Jaeger
const trace = await until(async () => {
  const res = await fetch(`${JAEGER}/api/traces?service=results-service&operation=${encodeURIComponent('game.finished.results process')}&limit=5&lookback=1h`);
  const traces = (await res.json()).data ?? [];
  const services = (t) => new Set(Object.values(t.processes).map((p) => p.serviceName));
  return traces.map(services).find((s) => ['game-service', 'auth-service', 'profile-service', 'results-service'].every((x) => s.has(x)));
}, 20000);
assert(trace, `una traza recorre ${trace ? [...trace].join(' -> ') : 'Go, Java, Node y C#'}`);
console.log(`\nOK — Jaeger: ${JAEGER}/search?service=results-service`);
