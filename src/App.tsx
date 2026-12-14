import { useEffect, useMemo, useState } from 'react';
import { GAME_SERVICE, IAM_BASE_URL } from './config';
import { GameCanvas } from './game/GameCanvas';
import { createIamClient, type Session } from './iam/iamClient';
import { messageOf } from './iam/messages';
import { createOrgApi } from './iam/orgApi';
import type { Room } from './net/client';
import { createMockClient } from './net/mockClient';
import { Console } from './screens/Console';
import { Invite } from './screens/Invite';
import { Lobby } from './screens/Lobby';
import { Login } from './screens/Login';
import { VerifyEmail } from './screens/VerifyEmail';

// 탭을 닫으면 로그인이 풀리도록 sessionStorage에 둔다.
const iam = createIamClient({ baseUrl: IAM_BASE_URL, storage: sessionStorage });
const orgApi = createOrgApi(iam);

type State = { status: 'loading' } | { status: 'anonymous' } | { status: 'signed-in'; session: Session };

export function App() {
  const token = new URLSearchParams(location.search).get('token');
  if (token && location.pathname === '/verify-email') return <VerifyEmail iam={iam} token={token} />;
  if (token && location.pathname === '/invite') return <Invite api={orgApi} token={token} />;
  return <Service />;
}

function Service() {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [notice, setNotice] = useState('');

  useEffect(() => {
    iam
      .loadSession()
      .then((session) => setState(session ? { status: 'signed-in', session } : { status: 'anonymous' }))
      .catch((e) => {
        setNotice(messageOf(e));
        setState({ status: 'anonymous' });
      });
  }, []);

  const guard = async (task: () => Promise<void>) => {
    setNotice('');
    try {
      await task();
    } catch (e) {
      setNotice(messageOf(e));
      throw e;
    }
  };

  const logout = async () => {
    await iam.logout();
    setState({ status: 'anonymous' });
  };

  return (
    <main style={{ fontFamily: 'system-ui', padding: 16 }}>
      {notice && <p role="alert">{notice}</p>}
      {state.status === 'loading' && <p>불러오는 중...</p>}
      {state.status === 'anonymous' && (
        <Login
          onLogin={(email, password) =>
            guard(async () => setState({ status: 'signed-in', session: await iam.login(email, password) }))
          }
          onRegister={(email, password) =>
            guard(async () => {
              await iam.register(email, password);
              setNotice('가입했습니다. 메일로 보낸 인증 링크를 연 뒤 로그인하세요.');
            })
          }
        />
      )}
      {state.status === 'signed-in' && (
        <>
          <p>
            {state.session.user.email} <button onClick={logout}>로그아웃</button>
          </p>
          <Home session={state.session} />
        </>
      )}
    </main>
  );
}

/** 로그인 후 화면: 게임(GAME 서비스 권한이 있을 때)과 관리(조직 관리자·운영자) */
function Home({ session }: { session: Session }) {
  const canPlay = session.services.includes(GAME_SERVICE);
  const [tab, setTab] = useState<'game' | 'console'>(canPlay ? 'game' : 'console');
  return (
    <>
      <nav>
        <button aria-pressed={tab === 'game'} onClick={() => setTab('game')} style={{ marginRight: 4 }}>게임</button>
        <button aria-pressed={tab === 'console'} onClick={() => setTab('console')}>관리</button>
      </nav>
      {tab === 'game' &&
        (canPlay ? (
          <Game session={session} />
        ) : (
          <p role="alert">이 계정에는 게임({GAME_SERVICE}) 사용 권한이 없습니다. 조직 관리자에게 역할 부여를 요청하세요.</p>
        ))}
      {tab === 'console' && <Console api={orgApi} operator={session.services.includes('IAM')} />}
    </>
  );
}

function Game({ session }: { session: Session }) {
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
