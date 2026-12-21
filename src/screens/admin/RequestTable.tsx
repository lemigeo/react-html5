import { formatPrice, periodLabel, statusBadge, statusLabel } from '../../iam/purchaseRequests';
import type { PurchaseRequest } from '../../iam/types';

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('ko-KR') : '');

/** 조직 관리자와 운영자가 같이 쓰는 구매 요청 표. 행마다 필요한 버튼은 actions 로 받는다. */
export function RequestTable(props: {
  requests: PurchaseRequest[];
  showOrg?: boolean;
  actions?: (request: PurchaseRequest) => React.ReactNode;
}) {
  const { requests, showOrg, actions } = props;
  if (requests.length === 0) return <p>구매 요청이 없습니다.</p>;
  return (
    <table>
      <thead>
        <tr>
          {showOrg && <th>조직</th>}
          <th>플랜</th>
          <th>좌석</th>
          <th>기간</th>
          <th>금액</th>
          <th>요청자</th>
          <th>요청일</th>
          <th>상태</th>
          <th>메모</th>
          {actions && <th />}
        </tr>
      </thead>
      <tbody>
        {requests.map((r) => (
          <tr key={r.id}>
            {showOrg && <td>{r.orgName}</td>}
            <td>{r.planName} <small>({r.planCode})</small></td>
            <td>{r.seatCount}</td>
            <td>{periodLabel(r.period)}</td>
            <td>{formatPrice(r.totalPrice, r.currency)}</td>
            <td>{r.requestedByEmail}</td>
            <td>{when(r.createdAt)}</td>
            <td>
              <span className={statusBadge(r.status)}>{statusLabel(r.status)}</span>
              {r.decidedAt && <small> {when(r.decidedAt)}</small>}
            </td>
            <td>
              {r.requestNote && <div>요청: {r.requestNote}</div>}
              {r.decisionNote && <div>처리: {r.decisionNote}</div>}
            </td>
            {actions && <td>{actions(r)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
