import { useState, type FormEvent } from 'react';
import type { OrgApi } from '../../iam/orgApi';
import type { ContractPlan, Member, Plan, PlanService, PurchasePeriod, SubPlan } from '../../iam/types';
import { attempt, useLoad } from '../../iam/useLoad';
import { describeQuota } from '../../landing/plans';
import { PERIODS, describeEnds, formatPrice, periodLabel, sortPlans } from '../../iam/purchaseRequests';
import { Msg } from './Msg';
import { MyRequests } from './Orders';

const describe = (services: PlanService[]) =>
  services.map((s) => `${s.serviceCode} (${describeQuota(s)})`).join(', ') || '포함된 서비스 없음';

/**
 * 플랜은 구매 요청을 올리고 IAM 운영자가 승인하면 계약된다(결제는 다루지 않는다). 서비스를 쓰려면 구성원에게 좌석이 있어야 한다.
 * 직접 구매 API(contract-plans POST)는 아직 열려 있지만 이 화면은 요청 흐름만 쓴다.
 */
export function Plans({ api, orgId, system }: { api: OrgApi; orgId: string; system?: boolean }) {
  const [message, setMessage] = useState('');
  const { data, error, reload } = useLoad(async () => {
    const [catalog, contracts, members, requests, subPlans] = await Promise.all([
      api.catalog(), api.contractPlans(orgId), api.members(orgId), api.purchaseRequests(orgId), api.subPlans(),
    ]);
    const features = await api.planFeatures().catch(() => []); // 못 불러와도 구매 요청은 할 수 있다(서버가 한도를 다시 검사한다)
    return { catalog, contracts, members, requests, subPlans, features };
  }, [orgId]);

  // 기간별 가격(서브플랜)이 있는 플랜만 요청할 수 있다. 기간 없는 계약은 연장할 수 없고, 승인 대기 중인 플랜은 다시 요청하지 않는다.
  const purchasable = data
    ? sortPlans(data.catalog).filter((p) =>
      data.subPlans.some((s) => s.planCode === p.code) &&
      !data.contracts.some((c) => c.planCode === p.code && c.status === 'ACTIVE' && !c.endsAt) &&
      !data.requests.some((r) => r.planCode === p.code && r.status === 'PENDING'))
    : [];
  // 구매한 플랜도 플랜 정렬 순서(예: BASIC, PRO, MAX)를 따른다
  const order = new Map(sortPlans(data?.catalog ?? []).map((p, i) => [p.code, i]));
  const contracts = [...(data?.contracts ?? [])].sort((a, b) => (order.get(a.planCode) ?? 999) - (order.get(b.planCode) ?? 999) || a.id - b.id);

  // 운영 조직(SYSTEM)은 서버가 플랜 구매를 막는다(400 system_organization). 고객 조직을 골라야 한다.
  if (system) {
    return (
      <section>
        <h3>플랜</h3>
        <p>운영 조직은 플랜을 구매할 수 없어요. 위에서 고객 조직을 골라 주세요.</p>
      </section>
    );
  }

  return (
    <section>
      <h3>플랜</h3>
      <Msg text={message || error} />
      {data && (
        <>
          <h4>구매한 플랜</h4>
          <p><small>플랜을 승인받은 것만으로는 서비스를 쓸 수 없어요. ① 역할 탭에서 플랜에 포함된 서비스가 들어간 역할을 만들고, ② 구성원에게 그 역할을 주고, ③ 아래에서 구성원에게 좌석을 할당해야 해요.</small></p>
          {contracts.length === 0 && <p>구매한 플랜이 없습니다.</p>}
          {contracts.map((c) => (
            <Contract key={c.id} api={api} orgId={orgId} contract={c} members={data.members} onChange={reload} onError={setMessage} />
          ))}

          <h4>플랜 구매 요청</h4>
          <p><small>요청하면 IAM 운영자가 승인한 뒤에 플랜이 계약됩니다. 기간이 남은 플랜을 다시 요청하면 만료일이 구매한 기간만큼 늘어납니다. 가격은 좌석 1개 기준입니다.</small></p>
          {purchasable.length === 0 && <p>요청할 수 있는 플랜이 없습니다.</p>}
          <ul className="grid">
            {purchasable.map((p) => (
              <li key={p.code}>
                <PlanRequestCard
                  api={api}
                  orgId={orgId}
                  plan={p}
                  subPlans={data.subPlans.filter((sp) => sp.planCode === p.code)}
                  maxSeats={data.features.find((f) => f.planCode === p.code && f.featureCode === 'MAX_USERS')?.limitValue ?? null}
                  current={data.contracts.find((c) => c.planCode === p.code && c.status === 'ACTIVE')}
                  onDone={reload}
                  onError={setMessage}
                />
              </li>
            ))}
          </ul>

          <MyRequests api={api} orgId={orgId} requests={data.requests} onChange={reload} onError={setMessage} />
        </>
      )}
    </section>
  );
}

/**
 * 요청할 수 있는 플랜 한 장. 판매하는 기간(서브플랜)을 고르고 좌석 수를 적은 뒤 '구매 요청'을 누르면 운영자 승인 대기 상태가 된다.
 * 이미 계약한 플랜이면 승인될 때 만료일이 구매한 기간만큼 늘어난다.
 */
function PlanRequestCard(props: {
  api: OrgApi; orgId: string; plan: Plan; subPlans: SubPlan[]; maxSeats: number | null; current?: ContractPlan; onDone: () => void; onError: (m: string) => void;
}) {
  const { api, orgId, plan, subPlans, maxSeats, current, onDone, onError } = props;
  const offered = PERIODS.filter((p) => subPlans.some((s) => s.period === p.value));
  const [seatCount, setSeatCount] = useState(current?.seatCount ?? 1);
  const [period, setPeriod] = useState<PurchasePeriod>(offered.find((p) => p.value === 'MONTH')?.value ?? offered[0]?.value ?? 'MONTH');
  const [note, setNote] = useState('');
  const selected = subPlans.find((s) => s.period === period);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void attempt(() => api.requestPurchase(orgId, plan.code, seatCount, period, note), () => { setNote(''); onDone(); }, onError);
  };

  return (
    <form className="tile static plan" onSubmit={submit}>
      <span className="name">{plan.name}</span>
      <span className="badge gray">{plan.code}</span>
      {current && <span className="badge blue">이용 중 · {describeEnds(current.endsAt)} · 구매하면 기간이 늘어납니다</span>}
      {plan.description && <p>{plan.description}</p>}
      <ul>
        {plan.services.map((s) => (
          <li key={s.serviceCode}>{s.serviceCode}: {describeQuota(s)}</li>
        ))}
        {plan.services.length === 0 && <li>포함된 서비스 없음</li>}
      </ul>
      <div role="group" aria-label={`${plan.code} 사용 기간`} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {offered.map((p) => {
          const sub = subPlans.find((s) => s.period === p.value)!;
          return (
            <button type="button" key={p.value} className={period === p.value ? 'btn-blue' : undefined} aria-pressed={period === p.value} onClick={() => setPeriod(p.value)}>
              {p.label} · {formatPrice(sub.price, sub.currency)}
            </button>
          );
        })}
      </div>
      <label>
        좌석 수{' '}
        <input type="number" min={1} max={maxSeats ?? undefined} value={seatCount} onChange={(e) => setSeatCount(Number(e.target.value))} aria-label={`${plan.code} 좌석 수`} />
        {maxSeats !== null && <small> (최대 {maxSeats}명)</small>}
      </label>
      {selected && (
        <p>합계 <strong>{formatPrice(selected.price * Math.max(seatCount, 0), selected.currency)}</strong> ({periodLabel(period)}, 좌석 {seatCount}개)</p>
      )}
      <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="운영자에게 남길 메모(선택)" aria-label={`${plan.code} 요청 메모`} />
      <button className="btn-primary" disabled={seatCount < 1 || (maxSeats !== null && seatCount > maxSeats) || !selected}>구매 요청</button>
    </form>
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
      <strong>{contract.planName}</strong> ({contract.planCode}) — 좌석 {contract.usedSeats}/{contract.seatCount} — {describeEnds(contract.endsAt)}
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
