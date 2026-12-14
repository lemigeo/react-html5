import { useState, type FormEvent } from 'react';
import type { OrgApi } from '../../iam/orgApi';
import type { ContractPlan, Member, PlanService } from '../../iam/types';
import { attempt, useLoad } from '../../iam/useLoad';
import { Msg } from './Msg';

const minutes = (seconds: number | null) => (seconds === null ? '제한 없음' : `${Math.round(seconds / 60)}분`);

const describe = (services: PlanService[]) =>
  services.map((s) => `${s.serviceCode} (1시간 ${minutes(s.hourlySeconds)}, 1일 ${minutes(s.dailySeconds)})`).join(', ') || '포함된 서비스 없음';

/** 플랜 구매는 계약을 만드는 것이며 결제는 다루지 않는다. 서비스를 쓰려면 구성원에게 좌석이 있어야 한다. */
export function Plans({ api, orgId }: { api: OrgApi; orgId: string }) {
  const [planCode, setPlanCode] = useState('');
  const [seatCount, setSeatCount] = useState(1);
  const [message, setMessage] = useState('');
  const { data, error, reload } = useLoad(async () => {
    const [catalog, contracts, members] = await Promise.all([api.catalog(), api.contractPlans(orgId), api.members(orgId)]);
    return { catalog, contracts, members };
  }, [orgId]);

  const purchasable = data?.catalog.filter((p) => !data.contracts.some((c) => c.planCode === p.code && c.status === 'ACTIVE')) ?? [];

  const buy = (event: FormEvent) => {
    event.preventDefault();
    void attempt(() => api.purchase(orgId, planCode, seatCount), () => { setPlanCode(''); reload(); }, setMessage);
  };

  return (
    <section>
      <h3>플랜</h3>
      <Msg text={message || error} />
      {data && (
        <>
          <h4>구매한 플랜</h4>
          {data.contracts.length === 0 && <p>구매한 플랜이 없습니다.</p>}
          {data.contracts.map((c) => (
            <Contract key={c.id} api={api} orgId={orgId} contract={c} members={data.members} onChange={reload} onError={setMessage} />
          ))}

          <h4>플랜 구매</h4>
          <form onSubmit={buy}>
            <select value={planCode} onChange={(e) => setPlanCode(e.target.value)} aria-label="구매할 플랜">
              <option value="">플랜 선택...</option>
              {purchasable.map((p) => (
                <option key={p.code} value={p.code}>{p.name} — {describe(p.services)}</option>
              ))}
            </select>{' '}
            <input type="number" min={1} value={seatCount} onChange={(e) => setSeatCount(Number(e.target.value))} aria-label="좌석 수" />{' '}
            <button disabled={!planCode || seatCount < 1}>구매</button>
          </form>
        </>
      )}
    </section>
  );
}

function Contract(props: {
  api: OrgApi; orgId: string; contract: ContractPlan; members: Member[]; onChange: () => void; onError: (m: string) => void;
}) {
  const { api, orgId, contract, members, onChange, onError } = props;
  const [seats, setSeats] = useState(contract.seatCount);
  const seated = useLoad(() => api.seats(orgId, contract.id), [orgId, contract.id, contract.usedSeats]);
  const has = (memberId: string) => seated.data?.some((s) => s.memberId === memberId) ?? false;
  const run = (task: () => Promise<unknown>) => void attempt(task, onChange, onError);

  return (
    <div style={{ border: '1px solid #ccc', padding: 8, marginBottom: 8 }}>
      <strong>{contract.planName}</strong> ({contract.planCode}) — 좌석 {contract.usedSeats}/{contract.seatCount}
      <div>{describe(contract.services)}</div>
      <p>
        <input type="number" min={1} value={seats} onChange={(e) => setSeats(Number(e.target.value))} aria-label={`${contract.planCode} 좌석 수`} />{' '}
        <button onClick={() => run(() => api.changeSeatCount(orgId, contract.id, seats))} disabled={seats === contract.seatCount || seats < 1}>좌석 수 변경</button>
      </p>
      <table>
        <tbody>
          {members.filter((m) => m.status === 'ACTIVE').map((m) => (
            <tr key={m.id}>
              <td>{m.email}</td>
              <td>
                {has(m.id)
                  ? <button onClick={() => run(() => api.releaseSeat(orgId, contract.id, m.id))}>좌석 회수</button>
                  : <button onClick={() => run(() => api.assignSeat(orgId, contract.id, m.id))}>좌석 할당</button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
