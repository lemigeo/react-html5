import { useState } from 'react';
import type { OrgApi } from '../../iam/orgApi';
import { DEFAULT_ORDER_FILTER, ORDER_FILTERS, filterOrders, pendingCount, type OrderFilter } from '../../iam/purchaseRequests';
import type { PurchaseRequest } from '../../iam/types';
import { attempt, useLoad } from '../../iam/useLoad';
import { Msg } from './Msg';
import { RequestTable } from './RequestTable';

/** 상태 필터. 상태별 건수를 같이 보여 주고, 처음에는 승인 대기가 선택되어 있다. */
function StatusFilter({ requests, value, onChange }: { requests: PurchaseRequest[]; value: OrderFilter; onChange: (v: OrderFilter) => void }) {
  return (
    <div role="group" aria-label="주문 상태" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '8px 0' }}>
      {ORDER_FILTERS.map((f) => {
        const count = f.value === 'ALL' ? requests.length : requests.filter((r) => r.status === f.value).length;
        return (
          <button key={f.value} type="button" className={value === f.value ? 'btn-blue' : undefined} aria-pressed={value === f.value} onClick={() => onChange(f.value)}>
            {f.label} {count}
          </button>
        );
      })}
    </div>
  );
}

/** 우리 조직이 보낸 구매 요청 목록(플랜 탭에서 쓴다). 기본은 승인 대기이고, 대기 중인 요청은 취소할 수 있다. */
export function MyRequests(props: { api: OrgApi; orgId: string; requests: PurchaseRequest[]; onChange: () => void; onError: (m: string) => void }) {
  const { api, orgId, requests, onChange, onError } = props;
  const [filter, setFilter] = useState<OrderFilter>(DEFAULT_ORDER_FILTER);
  return (
    <div>
      <h4>구매 요청 내역 <small>(승인 대기 {pendingCount(requests)}건)</small></h4>
      <StatusFilter requests={requests} value={filter} onChange={setFilter} />
      <RequestTable
        requests={filterOrders(requests, filter)}
        actions={(r) =>
          r.status === 'PENDING' && (
            <button onClick={() => void attempt(() => api.cancelPurchaseRequest(orgId, r.id), onChange, onError)}>요청 취소</button>
          )
        }
      />
    </div>
  );
}

/** 모든 조직의 주문. 기본은 승인 대기이고, 승인하면 요청한 좌석 수와 기간으로 계약되며 거절하면 사유(메모)를 남긴다. */
export function OperatorOrders({ api }: { api: OrgApi }) {
  const [filter, setFilter] = useState<OrderFilter>(DEFAULT_ORDER_FILTER);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [message, setMessage] = useState('');
  const { data, error, reload } = useLoad(() => api.adminPurchaseRequests(), []);

  const decide = (id: number, approve: boolean) =>
    void attempt(
      () => (approve ? api.approvePurchaseRequest(id, notes[id]) : api.rejectPurchaseRequest(id, notes[id])),
      reload,
      setMessage,
    );

  return (
    <section>
      <h3>주문 {data && <small>(승인 대기 {pendingCount(data)}건)</small>}</h3>
      <Msg text={message || error} />
      {data && (
        <>
          <StatusFilter requests={data} value={filter} onChange={setFilter} />
          <RequestTable
            showOrg
            requests={filterOrders(data, filter)}
            actions={(r) =>
              r.status === 'PENDING' && (
                <>
                  <input
                    value={notes[r.id] ?? ''}
                    onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })}
                    maxLength={500}
                    placeholder="메모·거절 사유"
                    aria-label={`${r.id}번 주문 메모`}
                  />{' '}
                  <button onClick={() => decide(r.id, true)}>승인</button>{' '}
                  <button onClick={() => decide(r.id, false)}>거절</button>
                </>
              )
            }
          />
        </>
      )}
    </section>
  );
}
