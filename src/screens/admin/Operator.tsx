import { useState, type FormEvent } from 'react';
import type { OrgApi } from '../../iam/orgApi';
import type { Plan } from '../../iam/types';
import { attempt, useLoad } from '../../iam/useLoad';
import { Msg } from './Msg';

const TABS = [
  { id: 'orgs', label: '조직' },
  { id: 'services', label: '서비스' },
  { id: 'plans', label: '플랜' },
] as const;

type Tab = (typeof TABS)[number]['id'];

/** IAM 운영자 화면: 조직 목록·생성, 서비스 관리, 플랜 관리. 조직 단위 기능은 '조직 관리'에서 조직을 골라 쓴다. */
export function Operator({ api }: { api: OrgApi }) {
  const [tab, setTab] = useState<Tab>('orgs');
  return (
    <div>
      <nav>
        {TABS.map((t) => (
          <button key={t.id} aria-pressed={tab === t.id} onClick={() => setTab(t.id)} style={{ marginRight: 4 }}>{t.label}</button>
        ))}
      </nav>
      {tab === 'orgs' && <OrgList api={api} />}
      {tab === 'services' && <ServiceList api={api} />}
      {tab === 'plans' && <PlanList api={api} />}
    </div>
  );
}

function OrgList({ api }: { api: OrgApi }) {
  const [name, setName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [message, setMessage] = useState('');
  const { data, error, reload } = useLoad(() => api.adminOrgs(), []);

  // 조직을 만들고 첫 관리자(OWNER)를 초대한다. 관리자 초대가 실패해도 조직은 만들어진 상태이므로 그 사실을 알린다.
  const create = async (event: FormEvent) => {
    event.preventDefault();
    const orgName = name.trim();
    const owner = ownerEmail.trim();
    let orgId = '';
    await attempt(
      async () => {
        orgId = (await api.createOrg(orgName)).id;
        if (owner) await api.invite(orgId, owner, 'OWNER');
      },
      () => {
        setMessage(owner ? `${orgName} 조직을 만들고 ${owner} 로 관리자 초대 메일을 보냈습니다.` : `${orgName} 조직을 만들었습니다.`);
        setName('');
        setOwnerEmail('');
        reload();
      },
      (m) => {
        if (m && orgId) {
          setMessage(`${orgName} 조직은 만들었지만 관리자 초대에 실패했습니다: ${m}`);
          reload();
        } else setMessage(m);
      },
    );
  };

  return (
    <section>
      <h3>조직</h3>
      <form onSubmit={create}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="새 조직 이름" aria-label="새 조직 이름" />{' '}
        <input type="email" value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} placeholder="관리자(OWNER) 이메일" aria-label="관리자 이메일" />{' '}
        <button disabled={!name.trim()}>조직 만들기</button>
      </form>
      <Msg text={message || error} />
      <ul>
        {data?.map((o) => (
          <li key={o.id}>{o.name} <small>({o.kind}, {o.status})</small></li>
        ))}
      </ul>
    </section>
  );
}

function ServiceList({ api }: { api: OrgApi }) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const { data, error, reload } = useLoad(() => api.adminServices(), []);

  const create = (event: FormEvent) => {
    event.preventDefault();
    void attempt(() => api.createService(code.trim().toUpperCase(), name.trim()), () => { setCode(''); setName(''); reload(); }, setMessage);
  };

  return (
    <section>
      <h3>서비스</h3>
      <form onSubmit={create}>
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="코드 (예: GAME)" aria-label="서비스 코드" />{' '}
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="이름" aria-label="서비스 이름" />{' '}
        <button disabled={!code.trim() || !name.trim()}>서비스 등록</button>
      </form>
      <Msg text={message || error} />
      <table>
        <tbody>
          {data?.map((s) => (
            <tr key={s.code}>
              <td>{s.code}</td>
              <td>{s.name}{s.internalOnly && ' (내부 전용)'}</td>
              <td>{s.status}</td>
              <td>
                <button
                  onClick={() => void attempt(() => api.updateService(s.code, { status: s.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE' }), reload, setMessage)}
                >
                  {s.status === 'ACTIVE' ? '비활성화' : '활성화'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function PlanList({ api }: { api: OrgApi }) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const { data, error, reload } = useLoad(async () => {
    const [plans, services] = await Promise.all([api.adminPlans(), api.adminServices()]);
    return { plans, services: services.filter((s) => !s.internalOnly && s.status === 'ACTIVE') };
  }, []);

  const create = (event: FormEvent) => {
    event.preventDefault();
    void attempt(() => api.createPlan(code.trim().toUpperCase(), name.trim()), () => { setCode(''); setName(''); reload(); }, setMessage);
  };

  return (
    <section>
      <h3>플랜</h3>
      <form onSubmit={create}>
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="코드 (예: PRO)" aria-label="플랜 코드" />{' '}
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="이름" aria-label="플랜 이름" />{' '}
        <button disabled={!code.trim() || !name.trim()}>플랜 만들기</button>
      </form>
      <Msg text={message || error} />
      {data?.plans.map((p) => (
        <PlanCard key={p.code} api={api} plan={p} serviceCodes={data.services.map((s) => s.code)} onChange={reload} onError={setMessage} />
      ))}
    </section>
  );
}

/** 플랜의 서비스와 사용 시간 쿼터(분 단위로 입력, 서버에는 초 단위로 전달). 비우면 제한 없음. */
function PlanCard(props: { api: OrgApi; plan: Plan; serviceCodes: string[]; onChange: () => void; onError: (m: string) => void }) {
  const { api, plan, serviceCodes, onChange, onError } = props;
  const [service, setService] = useState('');
  const [hourly, setHourly] = useState('');
  const [daily, setDaily] = useState('');
  const toSeconds = (value: string) => (value.trim() === '' ? null : Math.round(Number(value) * 60));
  const run = (task: () => Promise<unknown>) => void attempt(task, onChange, onError);

  return (
    <div style={{ border: '1px solid #ccc', padding: 8, marginBottom: 8 }}>
      <strong>{plan.name}</strong> ({plan.code}) {plan.status === 'RETIRED' && <em>판매 종료</em>}{' '}
      <button onClick={() => run(() => api.updatePlan(plan.code, { status: plan.status === 'ACTIVE' ? 'RETIRED' : 'ACTIVE' }))}>
        {plan.status === 'ACTIVE' ? '판매 종료' : '판매 재개'}
      </button>
      <ul>
        {plan.services.map((s) => (
          <li key={s.serviceCode}>
            {s.serviceCode}: 1시간 {s.hourlySeconds === null ? '제한 없음' : `${s.hourlySeconds / 60}분`}, 1일 {s.dailySeconds === null ? '제한 없음' : `${s.dailySeconds / 60}분`}{' '}
            <button onClick={() => run(() => api.removePlanService(plan.code, s.serviceCode))}>제거</button>
          </li>
        ))}
      </ul>
      <select value={service} onChange={(e) => setService(e.target.value)} aria-label={`${plan.code} 서비스`}>
        <option value="">서비스 선택...</option>
        {serviceCodes.map((c) => (
          <option key={c} value={c}>{c}</option>
        ))}
      </select>{' '}
      <input value={hourly} onChange={(e) => setHourly(e.target.value)} placeholder="1시간 쿼터(분)" size={12} aria-label={`${plan.code} 1시간 쿼터`} />{' '}
      <input value={daily} onChange={(e) => setDaily(e.target.value)} placeholder="1일 쿼터(분)" size={12} aria-label={`${plan.code} 1일 쿼터`} />{' '}
      <button disabled={!service} onClick={() => run(() => api.setPlanService(plan.code, service, toSeconds(hourly), toSeconds(daily)))}>
        서비스 추가·변경
      </button>
    </div>
  );
}
