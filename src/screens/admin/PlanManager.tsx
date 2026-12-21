import { useState, type FormEvent } from 'react';
import type { OrgApi } from '../../iam/orgApi';
import { PERIODS, formatPrice, periodLabel, sortPlans } from '../../iam/purchaseRequests';
import type { Plan, PlanFeature, PurchasePeriod, ServiceInfo, SubPlan } from '../../iam/types';
import { messageOf } from '../../iam/messages';
import { attempt, useLoad } from '../../iam/useLoad';
import { Msg } from './Msg';

/**
 * 플랜·서브플랜 관리(운영자). 위쪽 표에서 플랜을 만들고 판매 기간별 가격을 한눈에 본 뒤, '관리'로 고른 플랜의
 * 설명, 서비스와 사용 시간 쿼터, 기간별 가격(서브플랜)을 고친다. 할인은 프로모션 기능으로 따로 만들 예정이다.
 */
export function PlanManager({ api }: { api: OrgApi }) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [selected, setSelected] = useState('');
  const [message, setMessage] = useState('');
  const { data, error, reload } = useLoad(async () => {
    const [plans, services] = await Promise.all([api.adminPlans(), api.adminServices()]);
    // 기간별 가격·기능 한도를 못 불러와도(서버가 아직 새 API를 모르는 경우 등) 플랜 목록은 보여 준다
    const warnings: string[] = [];
    const subPlans = await api.subPlans().catch((e) => { warnings.push(`기간별 가격을 불러오지 못했습니다: ${messageOf(e)}`); return [] as SubPlan[]; });
    const features = await api.planFeatures().catch((e) => { warnings.push(`플랜 기능 한도를 불러오지 못했습니다: ${messageOf(e)}`); return [] as PlanFeature[]; });
    return { plans, subPlans, features, warnings, services: services.filter((s) => !s.internalOnly && s.status === 'ACTIVE') };
  }, []);

  const create = (event: FormEvent) => {
    event.preventDefault();
    const newCode = code.trim().toUpperCase();
    void attempt(() => api.createPlan(newCode, name.trim()), () => { setCode(''); setName(''); setSelected(newCode); reload(); }, setMessage);
  };

  const chosen = data?.plans.find((p) => p.code === selected);

  return (
    <section>
      <h3>플랜 관리</h3>
      <form onSubmit={create}>
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="코드 (예: PRO)" aria-label="플랜 코드" />{' '}
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="이름" aria-label="플랜 이름" />{' '}
        <button disabled={!code.trim() || !name.trim()}>플랜 만들기</button>
      </form>
      <Msg text={message || error} />
      {data?.warnings.map((w) => <Msg key={w} text={w} />)}
      {data && (
        <>
          <table>
            <thead>
              <tr><th>순서</th><th>플랜</th><th>상태</th><th>서비스</th><th>최대 좌석</th><th>판매 기간과 가격 (좌석 1개)</th><th /></tr>
            </thead>
            <tbody>
              {sortPlans(data.plans).map((p) => {
                const subs = data.subPlans.filter((s) => s.planCode === p.code);
                return (
                  <tr key={p.code} aria-selected={p.code === selected}>
                    <td>{p.sortOrder ?? 0}</td>
                    <td><strong>{p.name}</strong> <small>({p.code})</small></td>
                    <td>{p.status === 'ACTIVE' ? '판매 중' : '판매 종료'}</td>
                    <td>{p.services.map((x) => x.serviceCode).join(', ') || '없음'}</td>
                    <td>{seatLimitLabel(data.features.find((f) => f.planCode === p.code && f.featureCode === 'MAX_USERS'))}</td>
                    <td>
                      {subs.length === 0
                        ? <small>가격 미설정 (구매 요청 불가)</small>
                        : PERIODS.filter((per) => subs.some((s) => s.period === per.value)).map((per) => {
                          const s = subs.find((x) => x.period === per.value)!;
                          return <span key={per.value} className="badge gray" style={{ marginRight: 4 }}>{periodLabel(per.value)} {formatPrice(s.price, s.currency)}</span>;
                        })}
                    </td>
                    <td><button aria-pressed={p.code === selected} onClick={() => setSelected(p.code === selected ? '' : p.code)}>{p.code === selected ? '닫기' : '관리'}</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {chosen && (
            <PlanCard
              key={chosen.code}
              api={api}
              plan={chosen}
              subPlans={data.subPlans.filter((s) => s.planCode === chosen.code)}
              services={data.services}
              features={data.features.filter((f) => f.planCode === chosen.code)}
              onChange={reload}
              onError={setMessage}
            />
          )}
        </>
      )}
    </section>
  );
}

const seatLimitLabel = (f?: PlanFeature) => (!f ? '미설정(제한 없음)' : f.limitValue === null ? '제한 없음' : `${f.limitValue}명`);

/** 선택한 플랜의 상세 관리: 설명, 판매 상태, 기능 한도, 포함 서비스(여러 개)와 쿼터, 기간별 가격(서브플랜) */
function PlanCard(props: {
  api: OrgApi; plan: Plan; subPlans: SubPlan[]; services: ServiceInfo[]; features: PlanFeature[]; onChange: () => void; onError: (m: string) => void;
}) {
  const { api, plan, subPlans, services, features, onChange, onError } = props;
  const run = (task: () => Promise<unknown>) => void attempt(task, onChange, onError);

  return (
    <div style={{ border: '1px solid #ccc', padding: 8, marginBottom: 8 }}>
      <strong>{plan.name}</strong> ({plan.code}) {plan.status === 'RETIRED' && <em>판매 종료</em>}{' '}
      <button onClick={() => run(() => api.updatePlan(plan.code, { status: plan.status === 'ACTIVE' ? 'RETIRED' : 'ACTIVE' }))}>
        {plan.status === 'ACTIVE' ? '판매 종료' : '판매 재개'}
      </button>
      <SortOrderEditor api={api} plan={plan} onChange={onChange} onError={onError} />
      <DescriptionEditor api={api} plan={plan} onChange={onChange} onError={onError} />
      <FeatureEditor api={api} plan={plan} features={features} onChange={onChange} onError={onError} />
      <ServiceEditor api={api} plan={plan} services={services} onChange={onChange} onError={onError} />
      <SubPlanEditor api={api} plan={plan} subPlans={subPlans} onChange={onChange} onError={onError} />
    </div>
  );
}

/**
 * 플랜 기능 한도. MAX_USERS(계약할 수 있는 최대 좌석 수)를 정하고, 비우면 한도 없음.
 * 시드에 있는 USAGE, USAGE_HOURLY 같은 다른 기능은 지금 코드가 쓰지 않아 읽기 전용으로만 보여 준다.
 */
function FeatureEditor(props: { api: OrgApi; plan: Plan; features: PlanFeature[]; onChange: () => void; onError: (m: string) => void }) {
  const { api, plan, features, onChange, onError } = props;
  const current = features.find((f) => f.featureCode === 'MAX_USERS');
  const [value, setValue] = useState(current?.limitValue != null ? String(current.limitValue) : '');
  const limit = value.trim() === '' ? null : Number(value);
  const valid = limit === null || (Number.isInteger(limit) && limit >= 1);
  const others = features.filter((f) => f.featureCode !== 'MAX_USERS');
  return (
    <div>
      <h4>기능 한도</h4>
      <p>
        <label>
          최대 좌석 수(MAX_USERS){' '}
          <input value={value} onChange={(e) => setValue(e.target.value)} inputMode="numeric" size={8} placeholder="제한 없음" aria-label={`${plan.code} 최대 좌석 수`} />
        </label>{' '}
        <button disabled={!valid} onClick={() => void attempt(() => api.setPlanFeature(plan.code, 'MAX_USERS', limit), onChange, onError)}>저장</button>{' '}
        {current && <button onClick={() => void attempt(() => api.removePlanFeature(plan.code, 'MAX_USERS'), () => { setValue(''); onChange(); }, onError)}>설정 지우기</button>}
      </p>
      {others.length > 0 && (
        <p><small>기타 기능(현재 사용하지 않음): {others.map((f) => `${f.featureCode}=${f.limitValue ?? '제한 없음'}`).join(', ')}</small></p>
      )}
    </div>
  );
}

type ServiceRow = { on: boolean; hourly: string; daily: string };

const toMinutes = (seconds: number | null) => (seconds === null ? '' : String(seconds / 60));
const toSeconds = (value: string) => (value.trim() === '' ? null : Math.round(Number(value) * 60));

/**
 * 플랜에 포함할 서비스를 여러 개 한꺼번에 고른다. 서비스마다 포함 여부와 사용 시간 쿼터(분, 비우면 제한 없음)를 정하고
 * '서비스 저장'을 누르면 바뀐 것만 반영한다(추가·변경은 PUT, 체크를 해제한 서비스는 제외).
 */
function ServiceEditor(props: { api: OrgApi; plan: Plan; services: ServiceInfo[]; onChange: () => void; onError: (m: string) => void }) {
  const { api, plan, services, onChange, onError } = props;
  // 비활성이 된 서비스가 플랜에 남아 있으면 그 행도 보여 준다
  const all = [
    ...services.map((s) => ({ code: s.code, name: s.name })),
    ...plan.services.filter((ps) => !services.some((s) => s.code === ps.serviceCode)).map((ps) => ({ code: ps.serviceCode, name: ps.serviceCode })),
  ];
  const initial = (): Record<string, ServiceRow> =>
    Object.fromEntries(all.map(({ code }) => {
      const ps = plan.services.find((x) => x.serviceCode === code);
      return [code, { on: !!ps, hourly: toMinutes(ps?.hourlySeconds ?? null), daily: toMinutes(ps?.dailySeconds ?? null) }];
    }));
  const [rows, setRows] = useState<Record<string, ServiceRow>>(initial);
  const set = (code: string, patch: Partial<ServiceRow>) => setRows((r) => ({ ...r, [code]: { ...r[code], ...patch } }));

  const invalid = all.some(({ code }) => {
    const row = rows[code];
    if (!row?.on) return false;
    const h = toSeconds(row.hourly);
    const d = toSeconds(row.daily);
    return [row.hourly, row.daily].some((v) => v.trim() !== '' && !(Number(v) >= 0)) || (h !== null && d !== null && h > d);
  });

  const save = () =>
    void attempt(
      async () => {
        for (const { code } of all) {
          const row = rows[code];
          const before = plan.services.find((x) => x.serviceCode === code);
          if (!row) continue;
          if (row.on) {
            const h = toSeconds(row.hourly);
            const d = toSeconds(row.daily);
            if (!before || before.hourlySeconds !== h || before.dailySeconds !== d) await api.setPlanService(plan.code, code, h, d);
          } else if (before) {
            await api.removePlanService(plan.code, code);
          }
        }
      },
      onChange,
      onError,
    );

  return (
    <div>
      <h4>포함 서비스와 사용 시간 쿼터</h4>
      {all.length === 0 && <p><small>등록된 서비스가 없습니다. '서비스' 탭에서 먼저 서비스를 등록하세요.</small></p>}
      <table>
        <thead>
          <tr><th>포함</th><th>서비스</th><th>1시간 쿼터(분)</th><th>1일 쿼터(분)</th></tr>
        </thead>
        <tbody>
          {all.map(({ code, name }) => {
            const row = rows[code] ?? { on: false, hourly: '', daily: '' };
            return (
              <tr key={code}>
                <td><input type="checkbox" checked={row.on} onChange={(e) => set(code, { on: e.target.checked })} aria-label={`${plan.code}에 ${code} 포함`} /></td>
                <td>{name} <small>({code})</small></td>
                <td><input value={row.hourly} disabled={!row.on} onChange={(e) => set(code, { hourly: e.target.value })} placeholder="제한 없음" size={10} aria-label={`${plan.code} ${code} 1시간 쿼터`} /></td>
                <td><input value={row.daily} disabled={!row.on} onChange={(e) => set(code, { daily: e.target.value })} placeholder="제한 없음" size={10} aria-label={`${plan.code} ${code} 1일 쿼터`} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <button disabled={invalid || all.length === 0} onClick={save}>서비스 저장</button>
      {invalid && <small> 쿼터는 0 이상의 숫자이고, 1시간 쿼터는 1일 쿼터보다 클 수 없습니다.</small>}
    </div>
  );
}

/**
 * 서브플랜: 플랜을 하루·한 달·6개월·1년으로 파는 가격표(좌석 1개당). 가격이 없는 기간은 판매하지 않는다.
 * 할인은 프로모션 기능으로 따로 만들 예정이라 여기서는 다루지 않는다.
 */
function SubPlanEditor(props: { api: OrgApi; plan: Plan; subPlans: SubPlan[]; onChange: () => void; onError: (m: string) => void }) {
  const { api, plan, subPlans, onChange, onError } = props;
  return (
    <div>
      <h4>기간별 가격 (서브플랜, 좌석 1개 기준)</h4>
      {subPlans.length === 0 && <p><small>가격을 정한 기간이 없어 구매 요청을 받을 수 없습니다.</small></p>}
      <table>
        <tbody>
          {PERIODS.map((p) => (
            <SubPlanRow key={p.value} api={api} plan={plan} period={p.value} label={p.label} current={subPlans.find((s) => s.period === p.value)} onChange={onChange} onError={onError} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SubPlanRow(props: {
  api: OrgApi; plan: Plan; period: PurchasePeriod; label: string; current?: SubPlan; onChange: () => void; onError: (m: string) => void;
}) {
  const { api, plan, period, label, current, onChange, onError } = props;
  const [price, setPrice] = useState(current ? String(current.price) : '');
  const [currency, setCurrency] = useState(current?.currency ?? 'KRW');
  const value = Number(price);
  const valid = price.trim() !== '' && Number.isFinite(value) && value >= 0;
  return (
    <tr>
      <td>{label}</td>
      <td>
        <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" size={10} placeholder="판매 안 함" aria-label={`${plan.code} ${label} 가격`} />{' '}
        <input value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} maxLength={3} size={4} aria-label={`${plan.code} ${label} 통화`} />
      </td>
      <td>{current && <small>현재 {formatPrice(current.price, current.currency)}</small>}</td>
      <td>
        <button disabled={!valid} onClick={() => void attempt(() => api.setSubPlan(plan.code, period, value, currency), onChange, onError)}>저장</button>{' '}
        {current && <button onClick={() => void attempt(() => api.removeSubPlan(plan.code, period), () => { setPrice(''); onChange(); }, onError)}>판매 중지</button>}
      </td>
    </tr>
  );
}

/** 플랜 설명(조직 화면의 플랜 카드에 보인다). 비우면 지운다. */
function DescriptionEditor(props: { api: OrgApi; plan: Plan; onChange: () => void; onError: (m: string) => void }) {
  const { api, plan, onChange, onError } = props;
  const [text, setText] = useState(plan.description ?? '');
  return (
    <p>
      <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} size={50} placeholder="플랜 설명" aria-label={`${plan.code} 설명`} />{' '}
      <button disabled={text.trim() === (plan.description ?? '')} onClick={() => void attempt(() => api.updatePlan(plan.code, { description: text.trim() }), onChange, onError)}>설명 저장</button>
    </p>
  );
}

/** 목록 정렬 순서. 작을수록 앞이고 같으면 코드순이다. 예: BASIC 10, PRO 20, MAX 30 */
function SortOrderEditor(props: { api: OrgApi; plan: Plan; onChange: () => void; onError: (m: string) => void }) {
  const { api, plan, onChange, onError } = props;
  const [value, setValue] = useState(String(plan.sortOrder ?? 0));
  const order = Number(value);
  const valid = value.trim() !== '' && Number.isInteger(order) && order >= 0 && order <= 100000;
  return (
    <p>
      <label>
        정렬 순서{' '}
        <input value={value} onChange={(e) => setValue(e.target.value)} inputMode="numeric" size={6} aria-label={`${plan.code} 정렬 순서`} />
      </label>{' '}
      <small>작을수록 앞 (예: BASIC 10, PRO 20, MAX 30)</small>{' '}
      <button disabled={!valid || order === (plan.sortOrder ?? 0)} onClick={() => void attempt(() => api.updatePlan(plan.code, { sortOrder: order }), onChange, onError)}>순서 저장</button>
    </p>
  );
}
