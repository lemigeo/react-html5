import { useEffect, useState } from 'react';
import { IAM_BASE_URL } from './config';
import { createIamClient, type Session } from './iam/iamClient';
import { messageOf } from './iam/messages';
import { createOrgApi } from './iam/orgApi';
import { Invite } from './screens/Invite';
import { Login } from './screens/Login';
import { VerifyEmail } from './screens/VerifyEmail';
import { serviceMenu } from './services';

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

/** 로그인 후 화면: 서비스 메뉴(services.tsx). 필요한 IAM 서비스 권한이 없는 항목은 안내만 보여 준다. */
function Home({ session }: { session: Session }) {
  const allowed = (item: (typeof serviceMenu)[number]) => !item.requires || session.services.includes(item.requires);
  const first = serviceMenu.find(allowed) ?? serviceMenu[0];
  const [tab, setTab] = useState(first.id);
  const item = serviceMenu.find((i) => i.id === tab) ?? first;
  return (
    <>
      <nav>
        {serviceMenu.map((i) => (
          <button key={i.id} aria-pressed={i.id === item.id} onClick={() => setTab(i.id)} style={{ marginRight: 4 }}>{i.label}</button>
        ))}
      </nav>
      {allowed(item) ? (
        item.render({ session, orgApi, iam })
      ) : (
        <p role="alert">이 계정에는 {item.label}({item.requires}) 사용 권한이 없습니다. 조직 관리자에게 역할 부여를 요청하세요.</p>
      )}
    </>
  );
}
