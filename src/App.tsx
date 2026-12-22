import { useEffect, useState } from 'react';
import { IAM_BASE_URL } from './config';
import { Home } from './home/Home';
import { createIamClient, type Session } from './iam/iamClient';
import { messageOf } from './iam/messages';
import { createOrgApi } from './iam/orgApi';
import { Landing } from './landing/Landing';
import { Invite } from './screens/Invite';
import { Login } from './screens/Login';
import { VerifyEmail } from './screens/VerifyEmail';

// 탭을 닫으면 로그인이 풀리도록 sessionStorage에 둔다.
const iam = createIamClient({ baseUrl: IAM_BASE_URL, storage: sessionStorage });
const orgApi = createOrgApi(iam);

type State = { status: 'loading' } | { status: 'anonymous' } | { status: 'signed-in'; session: Session };
type View = 'landing' | 'login' | 'register';

export function App() {
  const token = new URLSearchParams(location.search).get('token');
  if (token && location.pathname === '/verify-email') return <VerifyEmail iam={iam} token={token} />;
  if (token && location.pathname === '/invite') return <Invite api={orgApi} token={token} />;
  return <Service />;
}

// 로그인 전 플랜 소개용. 로그인이 필요하면 실패하고, 그때 랜딩은 기본 안내를 보여 준다.
const loadPublicPlans = () => iam.anonymous('/plans');

function Service() {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [view, setView] = useState<View>('landing');
  const [notice, setNotice] = useState('');
  const [info, setInfo] = useState('');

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
    setInfo('');
    try {
      await task();
    } catch (e) {
      setNotice(messageOf(e));
      throw e;
    }
  };

  /** 역할·좌석이 바뀐 뒤에도 로그인 때 받은 서비스 목록이 낡지 않도록 다시 불러온다. 실패하면 화면은 그대로 둔다. */
  const refreshSession = async () => {
    try {
      const session = await iam.loadSession();
      if (session) setState({ status: 'signed-in', session });
    } catch {
      // 일시적인 오류는 무시한다(다음에 다시 시도)
    }
  };

  const logout = async () => {
    await iam.logout();
    setView('landing');
    setState({ status: 'anonymous' });
  };

  if (state.status === 'loading') return <p style={{ padding: 24 }}>불러오는 중...</p>;
  if (state.status === 'signed-in') return <Home session={state.session} orgApi={orgApi} iam={iam} onLogout={logout} onRefresh={refreshSession} />;

  if (view === 'landing') {
    return (
      <>
        {notice && <p role="alert" style={{ margin: 12 }}>{notice}</p>}
        <Landing onLogin={() => setView('login')} onRegister={() => setView('register')} loadPlans={loadPublicPlans} />
      </>
    );
  }
  return (
    <Login
      mode={view}
      onModeChange={(mode) => {
        setNotice('');
        setInfo('');
        setView(mode);
      }}
      onHome={() => {
        setNotice('');
        setInfo('');
        setView('landing');
      }}
      notice={notice}
      info={info}
      onLogin={(email, password) => guard(async () => setState({ status: 'signed-in', session: await iam.login(email, password) }))}
      onRegister={(email, password) =>
        guard(async () => {
          await iam.register(email, password);
          setView('login');
          setInfo('가입했습니다. 메일로 보낸 인증 링크를 연 뒤 로그인하세요.');
        })
      }
    />
  );
}
