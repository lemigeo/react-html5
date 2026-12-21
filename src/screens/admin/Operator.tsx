import { useState, type FormEvent } from 'react';
import type { OrgApi } from '../../iam/orgApi';
import { attempt, useLoad } from '../../iam/useLoad';
import { Msg } from './Msg';
import { OperatorOrders } from './Orders';
import { PlanManager } from './PlanManager';

const TABS = [
  { id: 'orgs', label: '조직' },
  { id: 'services', label: '서비스' },
  { id: 'plans', label: '플랜 관리' },
  { id: 'orders', label: '주문' },
] as const;

type Tab = (typeof TABS)[number]['id'];

/** IAM 운영자 화면: 조직 목록·생성, 서비스 관리, 플랜·서브플랜 관리, 주문(구매 요청) 처리. 조직 단위 기능은 '조직 관리'에서 조직을 골라 쓴다. */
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
      {tab === 'plans' && <PlanManager api={api} />}
      {tab === 'orders' && <OperatorOrders api={api} />}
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
