import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException,
  OnModuleInit } from '@nestjs/common';
import { Pool, PoolClient } from 'pg';
import { type Avatar, CATALOG, DEFAULT_AVATAR, findCosmetic, invalidSlot } from '../cosmetics/catalog';
import { PG, SCHEMA } from '../db';

export type Identity = { id: string; name: string; role: 'TEACHER' | 'STUDENT' | 'GUEST' };
export type ProfileView = {
  id: string; displayName: string; isGuest: boolean; avatar: Avatar; coins: number; owned: string[]; migratedTo: string | null;
};
type Owner = { displayName: string; isGuest: boolean };

@Injectable()
export class ProfilesService implements OnModuleInit {
  constructor(@Inject(PG) private readonly pool: Pool) {}

  async onModuleInit() {
    await this.pool.query(SCHEMA);
  }

  /** Perfil del usuario del token; se crea en su primera visita (registro, invitado o primer crédito). */
  async me(id: Identity): Promise<ProfileView> {
    await this.ensure(this.pool, id.id, { displayName: id.name, isGuest: id.role === 'GUEST' });
    return (await this.find(id.id))!;
  }

  async find(profileId: string): Promise<ProfileView | null> {
    const { rows } = await this.pool.query('SELECT * FROM profiles WHERE id = $1', [profileId]);
    if (!rows[0]) return null;
    const owned = await this.pool.query('SELECT cosmetic_id FROM owned_cosmetics WHERE profile_id = $1 ORDER BY cosmetic_id', [profileId]);
    const r = rows[0];
    return { id: r.id, displayName: r.display_name, isGuest: r.is_guest, avatar: { ...DEFAULT_AVATAR, ...r.avatar },
      coins: Number(r.coins), owned: owned.rows.map((o) => o.cosmetic_id), migratedTo: r.migrated_to };
  }

  /** Invitados: solo cosméticos STARTER. Estudiantes: STARTER + los PREMIUM desbloqueados. */
  async updateAvatar(id: Identity, input: Partial<Avatar>): Promise<ProfileView> {
    const profile = await this.me(id);
    const avatar: Avatar = {
      color: String(input?.color ?? profile.avatar.color), hat: String(input?.hat ?? ''),
      glasses: String(input?.glasses ?? ''), accessory: String(input?.accessory ?? ''),
    };
    const bad = invalidSlot(avatar, new Set(profile.owned));
    if (bad) throw new ForbiddenException(`cosmético no disponible: ${bad}`);
    await this.pool.query('UPDATE profiles SET avatar = $2 WHERE id = $1', [id.id, JSON.stringify(avatar)]);
    return { ...profile, avatar };
  }

  /** Compra un PREMIUM con monedas (solo estudiantes). Todo o nada: la compra y el cobro van en una transacción. */
  async unlock(id: Identity, cosmeticId: string): Promise<ProfileView> {
    const item = findCosmetic(cosmeticId);
    if (!item || item.tier !== 'PREMIUM') throw new NotFoundException('cosmético premium no existe');
    if (id.role !== 'STUDENT') throw new ForbiddenException('regístrate para desbloquear cosméticos premium');
    await this.me(id);
    await this.tx(async (c) => {
      const added = await c.query('INSERT INTO owned_cosmetics (profile_id, cosmetic_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [id.id, item.id]);
      if (added.rowCount === 0) return; // ya lo tenía: no se cobra dos veces
      const paid = await c.query('UPDATE profiles SET coins = coins - $2::bigint WHERE id = $1 AND coins >= $2::bigint', [id.id, item.price]);
      if (paid.rowCount === 0) throw new BadRequestException(`monedas insuficientes (cuesta ${item.price})`);
      await c.query('INSERT INTO coin_transactions (profile_id, amount, origin, reference_id) VALUES ($1, $2, $3, $4)',
        [id.id, -item.price, 'UNLOCK', item.id]);
    });
    return (await this.find(id.id))!;
  }

  /** Idempotente por (perfil, origin, referenceId): repetir el mismo crédito no suma dos veces. */
  async awardCoins(profileId: string, amount: number, origin: string, referenceId: string, owner?: Owner): Promise<number> {
    if (!Number.isInteger(amount) || amount <= 0) throw new BadRequestException('amount debe ser entero > 0');
    if (!origin || !referenceId) throw new BadRequestException('origin y referenceId son obligatorios');
    return this.tx(async (c) => {
      await this.ensure(c, profileId, owner ?? { displayName: '', isGuest: false });
      const ins = await c.query(
        'INSERT INTO coin_transactions (profile_id, amount, origin, reference_id) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
        [profileId, amount, origin, referenceId]);
      const { rows } = ins.rowCount === 1
        ? await c.query('UPDATE profiles SET coins = coins + $2 WHERE id = $1 RETURNING coins', [profileId, amount])
        : await c.query('SELECT coins FROM profiles WHERE id = $1', [profileId]);
      return Number(rows[0].coins);
    });
  }

  /**
   * Migración invitado -> estudiante, atómica: las monedas del invitado pasan al estudiante y el invitado
   * queda marcado como migrado, o no pasa nada (ROLLBACK). Una segunda migración del mismo invitado da 409.
   */
  async migrate(student: Identity, guest: Identity): Promise<ProfileView> {
    if (student.role !== 'STUDENT') throw new ForbiddenException('solo una cuenta de estudiante recibe la migración');
    if (guest.role !== 'GUEST') throw new BadRequestException('guestToken no es de un invitado');
    await this.ensure(this.pool, guest.id, { displayName: guest.name, isGuest: true });
    await this.tx(async (c) => {
      await this.ensure(c, student.id, { displayName: student.name, isGuest: false });
      const { rows } = await c.query('SELECT coins, migrated_to FROM profiles WHERE id = $1', [guest.id]);
      if (rows[0].migrated_to) throw new ConflictException('este invitado ya fue migrado');
      const coins = Number(rows[0].coins);
      // El WHERE repite la lectura: si otra migración o crédito se coló entre medias, 0 filas -> 409.
      const claimed = await c.query(
        'UPDATE profiles SET coins = 0, migrated_to = $2 WHERE id = $1 AND migrated_to IS NULL AND coins = $3',
        [guest.id, student.id, coins]);
      if (claimed.rowCount !== 1) throw new ConflictException('el invitado cambió durante la migración, reintenta');
      await c.query('INSERT INTO coin_transactions (profile_id, amount, origin, reference_id) VALUES ($1, $2, $3, $4), ($5, $6, $3, $7)',
        [student.id, coins, 'MIGRATION', guest.id, guest.id, -coins, student.id]);
      await c.query('UPDATE profiles SET coins = coins + $2 WHERE id = $1', [student.id, coins]);
    });
    return (await this.find(student.id))!;
  }

  catalog() {
    return CATALOG;
  }

  private async ensure(c: Pool | PoolClient, id: string, owner: Owner) {
    await c.query(
      'INSERT INTO profiles (id, display_name, is_guest, avatar) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING',
      [id, owner.displayName, owner.isGuest, JSON.stringify(DEFAULT_AVATAR)]);
  }

  private async tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
    const c = await this.pool.connect();
    try {
      await c.query('BEGIN');
      const out = await fn(c);
      await c.query('COMMIT');
      return out;
    } catch (e) {
      await c.query('ROLLBACK');
      throw e;
    } finally {
      c.release();
    }
  }
}
