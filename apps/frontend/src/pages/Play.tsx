import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api';
import { type Avatar, AvatarBadge, Card, ErrorText } from '../ui';

type Player = { id: string; displayName: string; avatar: Avatar };
type Lobby = { topic: string; status: string; players: Player[] };

// Día 21: lobby por REST. Día 22 lo reemplaza por eventos WebSocket en vivo.
export default function PlayPage() {
  const { sessionId } = useParams();
  const [lobby, setLobby] = useState<Lobby | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Lobby>(`/game/sessions/${sessionId}/lobby`).then(setLobby, (e) => setError(e.message));
  }, [sessionId]);

  return (
    <Card className="mx-auto mt-12 max-w-2xl">
      <ErrorText error={error} />
      {lobby && (
        <>
          <h1 className="text-xl font-bold">{lobby.topic}</h1>
          <p className="mb-6 text-gray-500">El docente está eligiendo el juego…</p>
          <div className="flex flex-wrap gap-6">
            {lobby.players.map((p) => <AvatarBadge key={p.id} avatar={p.avatar} name={p.displayName} />)}
          </div>
        </>
      )}
    </Card>
  );
}
