export type Slot = 'color' | 'hat' | 'glasses' | 'accessory';
export type Tier = 'STARTER' | 'PREMIUM';
export type Cosmetic = { id: string; slot: Slot; value: string; tier: Tier; price: number };
export type Avatar = { color: string; hat: string; glasses: string; accessory: string };

const starter = (slot: Slot, value: string): Cosmetic => ({ id: `${slot}:${value}`, slot, value, tier: 'STARTER', price: 0 });
const premium = (slot: Slot, value: string, price: number): Cosmetic =>
  ({ id: `${slot}:${value}`, slot, value, tier: 'PREMIUM', price });

// El frontend dibuja cada `value` (emoji o color); aquí solo se decide quién puede usarlo.
export const CATALOG: Cosmetic[] = [
  ...['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#0ea5e9', '#ef4444'].map((c) => starter('color', c)),
  premium('color', '#eab308', 40),
  starter('hat', 'cap'), starter('hat', 'party'),
  premium('hat', 'grad', 30), premium('hat', 'crown', 50), premium('hat', 'tophat', 80),
  starter('glasses', 'classic'), premium('glasses', 'sun', 40),
  starter('accessory', 'bow'), premium('accessory', 'star', 60),
];

export const DEFAULT_AVATAR: Avatar = { color: '#6366f1', hat: '', glasses: '', accessory: '' };

export const findCosmetic = (id: string) => CATALOG.find((c) => c.id === id);

/** Devuelve el primer valor no permitido, o null si el avatar es válido. '' = slot vacío (siempre vale). */
export function invalidSlot(avatar: Avatar, owned: Set<string>): string | null {
  for (const slot of ['color', 'hat', 'glasses', 'accessory'] as Slot[]) {
    const value = avatar[slot] ?? '';
    if (value === '' && slot !== 'color') continue;
    const item = findCosmetic(`${slot}:${value}`);
    if (!item || (item.tier === 'PREMIUM' && !owned.has(item.id))) return `${slot}:${value}`;
  }
  return null;
}
