import { useParams } from 'react-router-dom';
import { LobbyView } from '../game/Lobby';
import { useGameSocket } from '../game/useGameSocket';
import { Card, ErrorText } from '../ui';

export default function PlayPage() {
  const { sessionId = '' } = useParams();
  const { state } = useGameSocket(sessionId);

  return (
    <Card className="mx-auto mt-12 max-w-2xl">
      <ErrorText error={state.error} />
      <LobbyView state={state} subtitle="El docente está eligiendo el juego…" />
    </Card>
  );
}
