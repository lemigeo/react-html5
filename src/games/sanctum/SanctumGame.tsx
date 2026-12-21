import { useEffect, useReducer, useState } from 'react';
import type { GameScreenProps } from '../../arcade/types';
import { createSanctumLink, usesGateway } from './link';
import { CharacterCreator } from './CharacterCreator';
import { DEFAULT_LOOK, loadLook, lookOf, randomLook, sameLook, saveLook, type Look } from './dango';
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

export function SanctumGame({ session, iam, onExit, onLock }: GameScreenProps) {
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
        <button onClick={() => setAttempt((n) => n + 1)}>다시 연결</button> <button onClick={onExit}>나가기</button>
      </section>
    );
  }
  return <Connected link={conn.link} onExit={onExit} onLock={onLock} onReconnect={() => setAttempt((n) => n + 1)} />;
}

function Connected({ link, onExit, onLock, onReconnect }: { link: SanctumLink; onExit: () => void; onLock?: GameScreenProps['onLock']; onReconnect: () => void }) {
  const [state, dispatch] = useReducer((s: ReturnType<typeof initialState>, a: Action) => reduce(s, a, Date.now()), link.me, initialState);
  const [error, setError] = useState('');
  const now = useNow();
  // 내 당고 모양. 이 브라우저에 저장해 둔 것이 있으면 그것을, 없으면 처음 한 번 무작위로 정한다(서버에 이미 있으면 서버 것을 따른다).
  const [saved, setSaved] = useState(() => !!loadLook());
  const [look, setLook] = useState<Look>(() => loadLook() ?? randomLook());
  const changeLook = (next: Look) => {
    setLook(next);
    saveLook(next);
    setSaved(true);
  };
  // 게임 서버 대기방에 들어가면 서버에 저장된 모양과 맞춘다
  const mineChar = state.room?.characters.find((c) => c.playerId === state.me);
  const waitingInRoom = state.inRoom && state.room?.phase === 'waiting';
  const serverLook = mineChar ? lookOf(mineChar) : undefined;
  useEffect(() => {
    if (!waitingInRoom || !serverLook || sameLook(serverLook, look)) return;
    if (!saved && !sameLook(serverLook, DEFAULT_LOOK)) {
      setLook(serverLook); // 다른 곳에서 만든 서버의 모양을 이어 받는다
      saveLook(serverLook);
      setSaved(true);
      return;
    }
    link.setLook(look).catch((e: Error) => setError(e.message));
  }, [waitingInRoom, serverLook?.shape, serverLook?.face, serverLook?.color, look, saved, link]);
  // 게임 서버의 방에 들어가 있는 동안(결과 화면 전까지)은 홈 이동 같은 다른 기능을 막는다
  const locked = state.inRoom && !state.closed && !state.end;
  useEffect(() => {
    onLock?.(locked);
    return () => onLock?.(false);
  }, [locked, onLock]);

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
        <button onClick={onReconnect}>다시 연결</button> <button onClick={onExit}>나가기</button>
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
      {(step === 'lobby' || step === 'waiting') && <CharacterCreator look={look} onChange={changeLook} />}
      {step === 'lobby' && (
        <>
          <SanctumLobby rooms={() => link.listRooms()} onCreate={(name, max) => run(link.createRoom(name, max))} onJoin={(id) => run(link.joinRoom(id))} />
          <p><button onClick={onExit}>나가기</button></p>
        </>
      )}
      {step === 'waiting' && !state.inRoom && <LobbyWaiting state={state} now={now} onStartGame={() => run(link.startGame())} onLeave={() => run(link.leave())} />}
      {step === 'waiting' && state.inRoom && <Waiting state={state} now={now} onStart={() => run(link.start())} onLeave={() => run(link.leave())} />}
      {step === 'placing' && <Placing state={state} now={now} onPlace={(c) => run(link.place(c))} onLeave={() => run(link.leave())} />}
      {step === 'playing' && <Playing state={state} now={now} onAct={(req) => run(link.act(req))} onLeave={() => run(link.leave())} />}
      {step === 'ended' && state.end && <Result end={state.end} me={state.me} onClose={() => dispatch({ type: 'reset' })} />}
    </section>
  );
}
