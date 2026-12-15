import { useMemo, useState } from 'react';
import type { GameScreenProps } from '../../arcade/types';
import { GameCanvas } from '../../game/GameCanvas';
import type { Room } from '../../net/client';
import { createMockClient } from '../../net/mockClient';
import { Lobby } from '../../screens/Lobby';

/** 첫 번째 게임(예제): 로비에서 방을 만들거나 들어가 필드를 돌아다닌다. */
export function SandboxGame({ session, onExit }: GameScreenProps) {
  const client = useMemo(() => createMockClient({ uid: session.user.id, name: session.user.email }), [session.user.id, session.user.email]);
  const [room, setRoom] = useState<Room | null>(null);
  const [error, setError] = useState('');

  const run = <T,>(task: Promise<T>, done: (value: T) => void) => {
    setError('');
    task.then(done).catch((e: Error) => setError(e.message));
  };

  if (!room) {
    return (
      <>
        {error && <p role="alert">{error}</p>}
        <Lobby client={client} onEnter={(task) => run(task, setRoom)} />
        <p><button onClick={onExit}>아케이드로</button></p>
      </>
    );
  }
  return (
    <section>
      {error && <p role="alert">{error}</p>}
      <h2>{room.name}</h2>
      <p>방향키로 이동합니다.</p>
      <GameCanvas />
      <p>
        <button onClick={() => run(client.leaveRoom(), () => setRoom(null))}>나가기</button>
      </p>
    </section>
  );
}
