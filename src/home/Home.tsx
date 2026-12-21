import { useEffect, useRef, useState } from 'react';
import type { Session } from '../iam/iamClient';
import type { OrgApi } from '../iam/orgApi';
import { useLoad } from '../iam/useLoad';
import type { MyOrg, OrgRole } from '../iam/types';
import { managementMenu, visibleManagement } from '../management';
import { serviceMenu, serviceState, type ServiceContext } from '../services';
import type { IamClient } from '../iam/iamClient';
import { Logo } from '../brand/Dango';

const ROLE_LABEL: Record<OrgRole, string> = { OWNER: '소유자', ADMIN: '관리자', MEMBER: '멤버' };

interface Props {
  session: Session;
  orgApi: OrgApi;
  iam: IamClient;
  onLogout: () => void;
  /** 서비스 권한 목록을 서버에서 다시 받는다 */
  onRefresh: () => Promise<void>;
}

/** 로그인 후 화면: 내 팀과 쓸 수 있는 서비스를 보여 주고, 서비스를 누르면 그 서비스 화면으로 들어간다. */
export function Home({ session, orgApi, iam, onLogout, onRefresh }: Props) {
  const { data: teams, error } = useLoad(() => orgApi.myOrgs(), []);
  const [teamId, setTeamId] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  // 서비스(게임)가 진행 중이면 홈 이동, 팀 선택, 새로고침, 로그아웃을 막는다
  const [locked, setLocked] = useState(false);

  // 서비스 화면에서 홈으로 돌아오면 권한을 다시 받는다(플랜 승인, 역할·좌석 부여가 반영되도록)
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (open === null) void onRefresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const list: MyOrg[] = teams ?? [];
  const team = list.find((t) => t.id === teamId) ?? list[0];
  const item = [...serviceMenu, ...managementMenu].find((i) => i.id === open);
  const management = visibleManagement(session.services, list);
  const name = session.user.email.split('@')[0];
  const ctx: ServiceContext = { session, orgApi, iam, team, onExit: () => setOpen(null), onLock: setLocked };

  return (
    <>
      <header className="bar">
        <div className="bar-in">
          <Logo onClick={locked ? undefined : () => setOpen(null)} />
          <span className="spacer" />
          {team && list.length > 1 && (
            <select value={team.id} onChange={(e) => setTeamId(e.target.value)} aria-label="내 팀 선택" disabled={locked}>
              {list.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          )}
          <button className="btn-ghost" disabled={locked} onClick={() => void onRefresh()} title="역할이나 플랜이 바뀌었다면 눌러서 권한을 다시 받아요">권한 새로고침</button>
          <span className="who">{session.user.email}</span>
          <button disabled={locked} onClick={onLogout}>로그아웃</button>
        </div>
      </header>
      <main className="page">
        {item ? (
          <>
            <p>
              <button className="btn-ghost" disabled={locked} onClick={() => setOpen(null)}>← 홈으로</button>
            </p>
            {item.render(ctx)}
          </>
        ) : (
          <>
            <h2>{name}님, 안녕하세요!</h2>
            <p className="sub">오늘은 무엇을 할까요?</p>

            <section className="section" aria-labelledby="teams">
              <h2 id="teams">내 팀</h2>
              {error && <p role="alert">{error}</p>}
              {teams && teams.length === 0 && <p className="sub">아직 소속된 팀이 없어요. 팀에서 초대를 받거나 운영자에게 요청하세요.</p>}
              <ul className="grid">
                {list.map((t) => (
                  <li key={t.id}>
                    <button className="tile" aria-pressed={t.id === team?.id} onClick={() => setTeamId(t.id)}>
                      <h3>{t.name}</h3>
                      <span className={`badge ${t.role === 'MEMBER' ? 'gray' : ''}`}>{ROLE_LABEL[t.role]}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            <section className="section" aria-labelledby="services">
              <h2 id="services">서비스</h2>
              <ul className="grid">
                {serviceMenu.map((s) => {
                  const state = serviceState(s, session.services);
                  const Icon = s.icon;
                  return (
                    <li key={s.id}>
                      <button className={`tile${state === 'locked' ? ' locked' : ''}`} disabled={state === 'locked'} onClick={() => setOpen(s.id)}>
                        <h3>
                          <span className="ico" style={s.accent}><Icon /></span>
                          {s.title}
                        </h3>
                        <p>{s.description}</p>
                        {state === 'locked' && <p role="status">이 서비스를 쓸 권한이 없어요. 팀 소유자에게 서비스가 들어간 역할과 좌석 부여를 요청하고, 받은 뒤에는 '권한 새로고침'을 눌러 주세요.</p>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>

            {management.length > 0 && (
              <section className="section" aria-labelledby="management">
                <h2 id="management">관리</h2>
                <ul className="grid">
                  {management.map((m) => {
                    const Icon = m.icon;
                    return (
                      <li key={m.id}>
                        <button className="tile" onClick={() => setOpen(m.id)}>
                          <h3>
                            <span className="ico" style={m.accent}><Icon /></span>
                            {m.title}
                          </h3>
                          <p>{m.description}</p>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </>
        )}
      </main>
    </>
  );
}
