import type { Plan, PurchasePeriod, PurchaseRequest, PurchaseRequestStatus } from './types';

const LABELS: Record<PurchaseRequestStatus, string> = {
  PENDING: '승인 대기',
  APPROVED: '승인됨',
  REJECTED: '거절됨',
  CANCELED: '취소됨',
};

export const statusLabel = (status: PurchaseRequestStatus): string => LABELS[status] ?? status;

/** 배지 색: 대기는 파랑, 승인은 기본(초록), 거절·취소는 회색 */
export const statusBadge = (status: PurchaseRequestStatus): string =>
  status === 'PENDING' ? 'badge blue' : status === 'APPROVED' ? 'badge' : 'badge gray';

/** 승인 대기 요청을 앞으로, 나머지는 최근 순(id 내림차순) */
export function sortRequests(list: readonly PurchaseRequest[]): PurchaseRequest[] {
  return [...list].sort((a, b) => Number(b.status === 'PENDING') - Number(a.status === 'PENDING') || b.id - a.id);
}

export const pendingCount = (list: readonly PurchaseRequest[]): number => list.filter((r) => r.status === 'PENDING').length;

export const PERIODS: { value: PurchasePeriod; label: string }[] = [
  { value: 'DAY', label: '하루' },
  { value: 'MONTH', label: '한 달' },
  { value: 'HALF_YEAR', label: '6개월' },
  { value: 'YEAR', label: '1년' },
];

export const periodLabel = (period: PurchasePeriod | undefined): string => PERIODS.find((p) => p.value === period)?.label ?? '기간 없음';

/** 계약 플랜의 사용 기간 표시: "~ 2027. 1. 16." / "만료됨" / "기간 제한 없음" */
export function describeEnds(endsAt: string | null, now: Date = new Date()): string {
  if (!endsAt) return '기간 제한 없음';
  const end = new Date(endsAt);
  return end.getTime() <= now.getTime() ? `만료됨 (${end.toLocaleDateString('ko-KR')})` : `${end.toLocaleDateString('ko-KR')}까지`;
}

/** 가격을 통화에 맞게 표시한다. 알 수 없는 통화 코드면 숫자와 코드를 그대로 붙인다 */
export function formatPrice(price: number, currency: string): string {
  try {
    return new Intl.NumberFormat('ko-KR', { style: 'currency', currency }).format(price);
  } catch {
    return `${price} ${currency}`;
  }
}

export type OrderFilter = 'ALL' | PurchaseRequestStatus;

/** 주문 목록의 상태 필터. 기본은 승인 대기(PENDING)이다. */
export const DEFAULT_ORDER_FILTER: OrderFilter = 'PENDING';

export const ORDER_FILTERS: { value: OrderFilter; label: string }[] = [
  { value: 'PENDING', label: '승인 대기' },
  { value: 'APPROVED', label: '승인됨' },
  { value: 'REJECTED', label: '거절됨' },
  { value: 'CANCELED', label: '취소됨' },
  { value: 'ALL', label: '전체' },
];

export const filterOrders = (list: readonly PurchaseRequest[], filter: OrderFilter): PurchaseRequest[] =>
  sortRequests(filter === 'ALL' ? list : list.filter((r) => r.status === filter));

/** 플랜을 정렬 순서(sortOrder, 작을수록 앞)로, 같으면 코드순으로 정렬한다. 예: BASIC(10), PRO(20), MAX(30) */
export function sortPlans<T extends Pick<Plan, 'code' | 'sortOrder'>>(plans: readonly T[]): T[] {
  return [...plans].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.code.localeCompare(b.code));
}
