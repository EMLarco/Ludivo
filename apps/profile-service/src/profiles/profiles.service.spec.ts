import { randomUUID } from 'crypto';
import { newDb } from 'pg-mem';
import type { Pool } from 'pg';
import { GameFinishedConsumer } from '../rabbitmq/game-finished.consumer';
import { type Identity, ProfilesService } from './profiles.service';

// Postgres en memoria. pg-mem no aísla transacciones entre queries sueltas: BEGIN guarda un backup y
// ROLLBACK lo restaura (los tests son secuenciales, una conexión a la vez).
async function setup() {
  const db = newDb();
  const pool = new (db.adapters.createPg().Pool)();
  const connect = pool.connect.bind(pool);
  pool.connect = async () => {
    const client = await connect();
    const query = client.query.bind(client);
    let backup: ReturnType<typeof db.backup> | undefined;
    client.query = (sql: any, params?: any) => {
      if (sql === 'BEGIN') backup = db.backup();
      else if (sql === 'ROLLBACK') backup?.restore();
      else if (sql !== 'COMMIT') return query(sql, params);
      return Promise.resolve({ rows: [], rowCount: 0 });
    };
    return client;
  };
  const svc = new ProfilesService(pool as Pool);
  await svc.onModuleInit();
  return svc;
}

const student = (): Identity => ({ id: randomUUID(), name: 'Ana', role: 'STUDENT' });
const guest = (): Identity => ({ id: randomUUID(), name: 'AnaPro', role: 'GUEST' });

describe('ProfilesService', () => {
  let svc: ProfilesService;
  beforeEach(async () => (svc = await setup()));

  it('crea el perfil en la primera visita y el avatar persiste', async () => {
    const ana = student();
    expect(await svc.me(ana)).toMatchObject({ id: ana.id, displayName: 'Ana', isGuest: false, coins: 0 });
    await svc.updateAvatar(ana, { color: '#ec4899', hat: 'cap', glasses: 'classic' });
    expect((await svc.me(ana)).avatar).toEqual({ color: '#ec4899', hat: 'cap', glasses: 'classic', accessory: '' });
  });

  it('invitado solo usa STARTER; estudiante desbloquea PREMIUM pagando monedas', async () => {
    const g = guest();
    await expect(svc.updateAvatar(g, { hat: 'crown' })).rejects.toThrow('hat:crown');
    await expect(svc.unlock(g, 'hat:crown')).rejects.toThrow('regístrate');

    const ana = student();
    await expect(svc.updateAvatar(ana, { hat: 'crown' })).rejects.toThrow('hat:crown');
    await expect(svc.unlock(ana, 'hat:crown')).rejects.toThrow('insuficientes');
    await svc.awardCoins(ana.id, 70, 'GAME', 's1');
    const after = await svc.unlock(ana, 'hat:crown');
    expect(after).toMatchObject({ coins: 20, owned: ['hat:crown'] });
    expect((await svc.unlock(ana, 'hat:crown')).coins).toBe(20); // repetir no cobra
    expect((await svc.updateAvatar(ana, { hat: 'crown' })).avatar.hat).toBe('crown');
  });

  it('awardCoins es idempotente por (origin, referenceId)', async () => {
    const id = randomUUID();
    expect(await svc.awardCoins(id, 10, 'GAME', 'session-1')).toBe(10);
    expect(await svc.awardCoins(id, 10, 'GAME', 'session-1')).toBe(10);
    expect(await svc.awardCoins(id, 5, 'GAME', 'session-2')).toBe(15);
    await expect(svc.awardCoins(id, 0, 'GAME', 'x')).rejects.toThrow('amount');
  });

  it('el consumer de game.finished acredita a cada jugador una sola vez', async () => {
    const consumer = new GameFinishedConsumer(svc);
    const [a, b] = [randomUUID(), randomUUID()];
    const ev = { sessionId: 's9', players: [
      { playerId: a, displayName: 'Ana', role: 'STUDENT', coins: 30 },
      { playerId: b, displayName: 'Beto', role: 'GUEST', coins: 5 },
    ] };
    await consumer.handle(ev);
    await consumer.handle(ev); // mensaje redelivered
    expect(await svc.find(a)).toMatchObject({ coins: 30, isGuest: false });
    expect(await svc.find(b)).toMatchObject({ coins: 5, isGuest: true, displayName: 'Beto' });
  });

  describe('migración invitado -> estudiante', () => {
    it('mueve las monedas y marca al invitado; repetir da 409', async () => {
      const [g, ana] = [guest(), student()];
      await svc.awardCoins(g.id, 25, 'GAME', 's1', { displayName: g.name, isGuest: true });
      await svc.awardCoins(ana.id, 10, 'GAME', 's0');
      expect((await svc.migrate(ana, g)).coins).toBe(35);
      expect(await svc.find(g.id)).toMatchObject({ coins: 0, migratedTo: ana.id });
      await expect(svc.migrate(ana, g)).rejects.toThrow('ya fue migrado');
      expect((await svc.find(ana.id))!.coins).toBe(35);
    });

    it('es atómica: si un paso falla no se mueve ninguna moneda (ROLLBACK)', async () => {
      const [g, ana] = [guest(), student()];
      await svc.awardCoins(g.id, 25, 'GAME', 's1', { displayName: g.name, isGuest: true });
      // Fuerza el fallo del INSERT del libro (clave única) después de vaciar al invitado en la misma transacción.
      await svc.awardCoins(ana.id, 1, 'MIGRATION', g.id);
      await expect(svc.migrate(ana, g)).rejects.toThrow();
      expect(await svc.find(g.id)).toMatchObject({ coins: 25, migratedTo: null });
      expect((await svc.find(ana.id))!.coins).toBe(1);
    });

    it('rechaza tokens con el rol equivocado', async () => {
      await expect(svc.migrate(guest(), guest())).rejects.toThrow('estudiante');
      await expect(svc.migrate(student(), student())).rejects.toThrow('invitado');
    });
  });
});
