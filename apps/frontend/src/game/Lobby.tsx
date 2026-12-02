import { AvatarBadge } from '../ui';
import type { GameState } from './state';

export function LobbyView({ state, subtitle }: { state: GameState; subtitle: string }) {
  return (
    <>
      <div className="mb-6 flex items-center gap-3">
        <h1 className="text-xl font-bold">{state.topic || 'Sala'}</h1>
        <span className={`h-2.5 w-2.5 rounded-full ${state.connected ? 'bg-green-500' : 'bg-gray-300'}`}
          title={state.connected ? 'conectado' : 'reconectando…'} />
        <span className="ml-auto text-sm text-gray-500">{state.players.length} jugadores</span>
      </div>
      <p className="mb-6 text-gray-500">{subtitle}</p>
      <ul className="flex flex-wrap gap-6" aria-label="Jugadores">
        {state.players.map((p) => (
          <li key={p.id}><AvatarBadge avatar={p.avatar} name={p.displayName} /></li>
        ))}
      </ul>
    </>
  );
}
