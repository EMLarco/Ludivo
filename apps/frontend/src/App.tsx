import { useEffect, useState } from 'react';

const API = import.meta.env.VITE_API_URL ?? 'http://localhost:8080/api';
const CHECKS = [
  { label: 'auth', path: '/auth/health' },
  { label: 'question (sessions)', path: '/sessions/health' },
  { label: 'game', path: '/game/health' },
  { label: 'profile', path: '/profile/health' },
  { label: 'results', path: '/results/health' },
];

type Status = 'loading' | 'ok' | 'down';

export default function App() {
  const [status, setStatus] = useState<Record<string, Status>>({});

  useEffect(() => {
    CHECKS.forEach(async ({ path }) => {
      setStatus((s) => ({ ...s, [path]: 'loading' }));
      try {
        const res = await fetch(`${API}${path}`);
        setStatus((s) => ({ ...s, [path]: res.ok ? 'ok' : 'down' }));
      } catch {
        setStatus((s) => ({ ...s, [path]: 'down' }));
      }
    });
  }, []);

  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="text-2xl font-bold">Ludivo</h1>
      <p className="mb-4 text-sm text-gray-500">Estado de servicios vía Traefik ({API})</p>
      <ul className="space-y-2">
        {CHECKS.map(({ label, path }) => {
          const s = status[path] ?? 'loading';
          const color = s === 'ok' ? 'bg-green-500' : s === 'down' ? 'bg-red-500' : 'bg-yellow-400';
          return (
            <li key={path} className="flex items-center gap-3 rounded border p-3">
              <span className={`h-3 w-3 rounded-full ${color}`} />
              <span className="font-medium">{label}</span>
              <code className="ml-auto text-xs text-gray-500">{path}</code>
              <span className="text-sm">{s}</span>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
