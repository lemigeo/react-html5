import { useEffect, useReducer, useState } from 'react';
import type { GameScreenProps } from '../../arcade/types';
import { createSanctumLink, usesGateway } from './link';
import { LobbyWaiting, Placing, Playing, Result, Waiting } from './Phases';
import type { SanctumLink } from './protocol';
import { SanctumLobby } from './SanctumLobby';
import { initialState, reduce, stepOf, type Action } from './state';
import { useNow } from './useNow';
import './sanctum.css';

const STEPS = [
  ['lobby', '로비'],
  ['waiting', '대기'],
  ['placing', '배치'],
  ['playing', '진행'],
  ['ended', '결과'],
] as const;

type Connection = { status: 'connecting' } | { status: 'ready'; link: SanctumLink } | { status: 'failed'; message: string };

export function SanctumGame({ session, iam, onExit }: GameScreenProps) {
  const [conn, setConn] = useState<Connection>({ status: 'connecting' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let link: SanctumLink | undefined;
    let cancelled = false;
    setConn({ status: 'connecting' });
    createSanctumLink(session, iam).then(
      (l) => {
        if (cancelled) l.close();
        else {
          link = l;
          setConn({ status: 'ready', link: l });
        }
      },
      (e: Error) => !cancelled && setConn({ status: 'failed', message: e.message }),
    );
    return () => {
      cancelled = true;
      link?.close();
    };
  }, [session, iam, attempt]);

  if (conn.status === 'connecting') return <p>{usesGateway ? '서버에 연결하는 중...' : '준비하는 중...'}</p>;
  if (conn.status === 'failed') {
    return (
      <section>
        <h2>Sanctum</h2>
        <p role="alert">{conn.message}</p>
        <button onClick={() => setAttempt((n) => n + 1)}>다시 연결</button> <button onClick={onExit}>아케이드로</button>
      </section>
    );
  }
  return <Connected link={conn.link} onExit={onExit} onReconnect={() => setAttempt((n) => n + 1)} />;
}

function Connected({ link, onExit, onReconnect }: { link: SanctumLink; onExit: () => void; onReconnect: () => void }) {
  const [state, dispatch] = useReducer((s: ReturnType<typeof initialState>, a: Action) => reduce(s, a, Date.now()), link.me, initialState);
  const [error, setError] = useState('');
  const now = useNow();

  useEffect(
    () =>
      link.subscribe((event) => {
        if (event.type === 'error') setError(event.message);
        dispatch(event);
      }),
    [link],
  );

  const run = (task: Promise<void>) => {
    setError('');
    task.catch((e: Error) => setError(e.message));
  };

  if (state.closed) {
    return (
      <section>
        <h2>Sanctum</h2>
        <p role="alert">{state.closed}</p>
        <button onClick={onReconnect}>다시 연결</button> <button onClick={onExit}>아케이드로</button>
      </section>
    );
  }

  const step = stepOf(state);
  return (
    <section>
      <h2>Sanctum</h2>
      <ol className="steps" aria-label="진행 단계">
        {STEPS.map(([id, label]) => (
          <li key={id} aria-current={id === step ? 'step' : undefined}>{label}</li>
        ))}
      </ol>
      {error && <p role="alert">{error}</p>}
      {step === 'lobby' && (
        <>
          <SanctumLobby rooms={() => link.listRooms()} onCreate={(name, max) => run(link.createRoom(name, max))} onJoin={(id) => run(link.joinRoom(id))} />
          <p><button onClick={onExit}>아케이드로</button></p>
        </>
      )}
      {step === 'waiting' && !state.inRoom && <LobbyWaiting state={state} onStartGame={() => run(link.startGame())} onLeave={() => run(link.leave())} />}
      {step === 'waiting' && state.inRoom && <Waiting state={state} now={now} onStart={() => run(link.start())} onLeave={() => run(link.leave())} />}
      {step === 'placing' && <Placing state={state} now={now} onPlace={(c) => run(link.place(c))} onLeave={() => run(link.leave())} />}
      {step === 'playing' && <Playing state={state} now={now} onAct={(req) => run(link.act(req))} onLeave={() => run(link.leave())} />}
      {step === 'ended' && state.end && <Result end={state.end} me={state.me} onClose={() => dispatch({ type: 'reset' })} />}
    </section>
  );
}
