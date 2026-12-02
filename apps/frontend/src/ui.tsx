import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';

export type Avatar = { color: string; hat: string; glasses?: string; accessory?: string };

export const AVATAR_COLORS = ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#0ea5e9', '#ef4444'];
export const HATS: Record<string, string> = { '': '', crown: '👑', cap: '🧢', tophat: '🎩', party: '🥳', grad: '🎓' };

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
  return <div className={`rounded-2xl bg-white p-6 shadow-sm ring-1 ring-gray-200 ${className}`}>{children}</div>;
}

export function ErrorText({ error }: { error: string | null }) {
  return error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null;
}

export function AvatarBadge({ avatar, name, size = 48 }: { avatar?: Avatar; name: string; size?: number }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative flex items-center justify-center rounded-full font-bold text-white"
        style={{ width: size, height: size, background: avatar?.color || AVATAR_COLORS[0], fontSize: size / 2.4 }}>
        {name.slice(0, 1).toUpperCase()}
        {avatar?.hat && HATS[avatar.hat] && (
          <span className="absolute -top-3" style={{ fontSize: size / 2.2 }} aria-hidden>{HATS[avatar.hat]}</span>
        )}
      </div>
      <span className="max-w-[6rem] truncate text-sm text-gray-700">{name}</span>
    </div>
  );
}

export function AvatarPicker({ value, onChange }: { value: Avatar; onChange: (a: Avatar) => void }) {
  return (
    <div className="space-y-2">
      <div className="flex gap-2" role="radiogroup" aria-label="Color">
        {AVATAR_COLORS.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={value.color === c} aria-label={c}
            onClick={() => onChange({ ...value, color: c })}
            className={`h-8 w-8 rounded-full ${value.color === c ? 'ring-4 ring-offset-2 ring-gray-400' : ''}`}
            style={{ background: c }} />
        ))}
      </div>
      <div className="flex gap-2" role="radiogroup" aria-label="Sombrero">
        {Object.entries(HATS).map(([k, emoji]) => (
          <button key={k} type="button" role="radio" aria-checked={value.hat === k} aria-label={k || 'sin sombrero'}
            onClick={() => onChange({ ...value, hat: k })}
            className={`h-9 w-9 rounded-lg border text-xl ${value.hat === k ? 'border-indigo-500 bg-indigo-50' : 'border-gray-200'}`}>
            {emoji || '∅'}
          </button>
        ))}
      </div>
    </div>
  );
}
