import { useParams } from 'react-router-dom';
import { useAuth } from '../auth';
import { LobbyView } from '../game/Lobby';
import { PodiumView } from '../game/Podium';
import { SandboxRenderer } from '../game/Sandbox';
import { useGameSocket } from '../game/useGameSocket';
import { VotePanel, VoteResult } from '../game/Vote';
import { Card, ErrorText } from '../ui';

export default function PlayPage() {
  const { sessionId = '' } = useParams();
  const me = useAuth((s) => s.user?.id);
  const { state, answer, castVote } = useGameSocket(sessionId);

  return (
    <Card className="mx-auto mt-6 sm:mt-12 max-w-2xl">
      {state.status === 'LOBBY' && <LobbyView state={state} subtitle="El docente está eligiendo el juego…" />}
      {state.status === 'VOTING' && state.vote && <VotePanel vote={state.vote} onVote={castVote} />}
      {state.status === 'PLAYING' && <VoteResult vote={state.vote} />}
      {state.status === 'PLAYING' && <SandboxRenderer state={state} me={me} onAnswer={answer} />}
      {state.status === 'FINISHED' && <PodiumView state={state} />}
      <ErrorText error={state.error} />
    </Card>
  );
}
