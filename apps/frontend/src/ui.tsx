import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';

export type Avatar = { color: string; hat: string; glasses?: string; accessory?: string };
export type Slot = 'color' | 'hat' | 'glasses' | 'accessory';
export type Cosmetic = { id: string; slot: Slot; value: string; tier: 'STARTER' | 'PREMIUM'; price: number };

export const AVATAR_COLORS = ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#0ea5e9', '#ef4444'];
// Cómo se dibuja cada valor del catálogo de profile-service (quién puede usarlo lo decide el backend).
export const EMOJI: Record<string, string> = {
  'hat:crown': '👑', 'hat:cap': '🧢', 'hat:tophat': '🎩', 'hat:party': '🥳', 'hat:grad': '🎓',
  'glasses:classic': '👓', 'glasses:sun': '🕶️', 'accessory:bow': '🎀', 'accessory:star': '⭐',
};
const SLOT_LABEL: Record<Slot, string> = { color: 'Color', hat: 'Sombrero', glasses: 'Gafas', accessory: 'Accesorio' };

export function Button({ className = '', variant = 'primary', ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' }) {
  const look = variant === 'primary'
    ? 'bg-indigo-600 text-white hover:bg-indigo-700 disabled:bg-indigo-300'
    : 'border border-gray-300 text-gray-700 hover:bg-gray-50';
  return <button className={`rounded-lg px-4 py-2 font-semibold transition ${look} ${className}`} {...props} />;
}

export function Field({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="block text-sm font-medium text-gray-700">
      {label}
      <input className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-indigo-500 focus:outline-none" {...props} />
    </label>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl bg-white p-4 shadow-sm sm:p-6 ring-1 ring-gray-200 ${className}`}>{children}</div>;
}

export function ErrorText({ error }: { error: string | null }) {
  return error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null;
}

export function AvatarBadge({ avatar, name, size = 48 }: { avatar?: Avatar; name: string; size?: number }) {
  const hat = avatar?.hat && EMOJI[`hat:${avatar.hat}`];
  const glasses = avatar?.glasses && EMOJI[`glasses:${avatar.glasses}`];
  const accessory = avatar?.accessory && EMOJI[`accessory:${avatar.accessory}`];
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative flex items-center justify-center rounded-full font-bold text-white"
        style={{ width: size, height: size, background: avatar?.color || AVATAR_COLORS[0], fontSize: size / 2.4 }}>
        {glasses ? <span aria-hidden>{glasses}</span> : name.slice(0, 1).toUpperCase()}
        {hat && <span className="absolute -top-3" style={{ fontSize: size / 2.2 }} aria-hidden>{hat}</span>}
        {accessory && <span className="absolute -bottom-1 -right-1" style={{ fontSize: size / 3 }} aria-hidden>{accessory}</span>}
      </div>
      <span className="max-w-[6rem] truncate text-sm text-gray-700">{name}</span>
    </div>
  );
}

/**
 * Editor de avatar desde el catálogo. STARTER siempre; PREMIUM solo si está en `owned`.
 * Con `onUnlock` los PREMIUM bloqueados se pueden comprar (estudiantes).
 */
export function AvatarPicker({ value, onChange, catalog, owned = [], onUnlock }: {
  value: Avatar; onChange: (a: Avatar) => void; catalog: Cosmetic[]; owned?: string[]; onUnlock?: (c: Cosmetic) => void;
}) {
  return (
    <div className="space-y-2">
      {(Object.keys(SLOT_LABEL) as Slot[]).map((slot) => {
        const items = catalog.filter((c) => c.slot === slot);
        if (items.length === 0) return null;
        const current = value[slot] ?? '';
        const button = (key: string, label: string, selected: boolean, onClick: () => void, opts: { disabled?: boolean; title?: string; color?: string } = {}) => (
          <button key={key} type="button" role="radio" aria-checked={selected} aria-label={label} title={opts.title ?? label}
            disabled={opts.disabled} onClick={onClick}
            className={`relative h-9 w-9 rounded-lg border text-xl disabled:opacity-40 ${selected ? 'border-indigo-500 ring-2 ring-indigo-300' : 'border-gray-200'}`}
            style={opts.color ? { background: opts.color } : undefined}>
            {opts.color ? '' : EMOJI[key] ?? '∅'}
          </button>
        );
        return (
          <div key={slot} className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label={SLOT_LABEL[slot]}>
            {slot !== 'color' && button(`${slot}:`, `sin ${SLOT_LABEL[slot].toLowerCase()}`, current === '', () => onChange({ ...value, [slot]: '' }))}
            {items.map((c) => {
              const locked = c.tier === 'PREMIUM' && !owned.includes(c.id);
              const color = slot === 'color' ? c.value : undefined;
              if (locked && onUnlock) {
                return (
                  <button key={c.id} type="button" onClick={() => onUnlock(c)} title={`Desbloquear por ${c.price} monedas`}
                    className="flex h-9 items-center gap-1 rounded-lg border border-dashed border-amber-400 px-2 text-sm">
                    {color ? <span className="h-4 w-4 rounded-full" style={{ background: color }} /> : EMOJI[c.id]}🔒{c.price}
                  </button>
                );
              }
              return button(c.id, c.value, current === c.value, () => onChange({ ...value, [slot]: c.value }),
                { disabled: locked, title: locked ? `Premium (${c.price} monedas) — solo con cuenta` : c.value, color });
            })}
          </div>
        );
      })}
    </div>
  );
}

export function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl bg-gray-50 p-3 text-center">
      <p className="text-2xl font-extrabold text-indigo-600">{value}</p>
      <p className="text-xs text-gray-500">{label}</p>
    </div>
  );
}
