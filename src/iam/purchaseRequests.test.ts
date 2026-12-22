import { describe, expect, it } from 'vitest';
import { DEFAULT_ORDER_FILTER, sortPlans, describeEnds, filterOrders, formatPrice, periodLabel, pendingCount, sortRequests, statusBadge, statusLabel } from './purchaseRequests';
import type { PurchaseRequest } from './types';

const make = (id: number, status: PurchaseRequest['status']): PurchaseRequest => ({
  id, orgId: 'o', orgName: 'Org', planCode: 'PRO', planName: '프로', seatCount: 2, period: 'MONTH', price: 1000, currency: 'KRW', totalPrice: 2000, status,
  requestedBy: 'u', requestedByEmail: 'a@b.c', requestNote: null, createdAt: '2026-12-16T00:00:00Z',
  decidedAt: null, decisionNote: null, contractPlanId: null,
});

describe('purchaseRequests', () => {
  it('상태를 한글로 보여 준다', () => {
    expect(statusLabel('PENDING')).toBe('승인 대기');
    expect(statusLabel('REJECTED')).toBe('거절됨');
  });

  it('대기 요청을 앞에, 나머지는 최근 순으로 정렬한다', () => {
    const sorted = sortRequests([make(1, 'PENDING'), make(3, 'APPROVED'), make(2, 'PENDING'), make(4, 'REJECTED')]);
    expect(sorted.map((r) => r.id)).toEqual([2, 1, 4, 3]);
  });

  it('원본 배열을 바꾸지 않고 대기 건수를 센다', () => {
    const list = [make(1, 'APPROVED'), make(2, 'PENDING')];
    sortRequests(list);
    expect(list.map((r) => r.id)).toEqual([1, 2]);
    expect(pendingCount(list)).toBe(1);
  });

  it('배지 색을 상태별로 고른다', () => {
    expect(statusBadge('PENDING')).toContain('blue');
    expect(statusBadge('CANCELED')).toContain('gray');
    expect(statusBadge('APPROVED')).toBe('badge');
  });

  it('기간 이름과 종료 표시를 만든다', () => {
    expect(periodLabel('HALF_YEAR')).toBe('6개월');
    expect(describeEnds(null)).toBe('기간 제한 없음');
    const now = new Date('2026-12-16T00:00:00Z');
    expect(describeEnds('2026-12-15T00:00:00Z', now)).toContain('만료됨');
    expect(describeEnds('2027-01-16T00:00:00Z', now)).toContain('까지');
  });

  it('가격을 통화와 함께 표시하고 알 수 없는 통화는 그대로 붙인다', () => {
    expect(formatPrice(9900, 'KRW')).toContain('9,900');
    expect(formatPrice(5, 'ZZ')).toBe('5 ZZ');
  });

  it('주문 목록은 기본적으로 승인 대기만 보여 준다', () => {
    const list = [make(1, 'APPROVED'), make(2, 'PENDING'), make(3, 'REJECTED'), make(4, 'PENDING')];
    expect(DEFAULT_ORDER_FILTER).toBe('PENDING');
    expect(filterOrders(list, DEFAULT_ORDER_FILTER).map((r) => r.id)).toEqual([4, 2]);
    expect(filterOrders(list, 'ALL').map((r) => r.id)).toEqual([4, 2, 3, 1]);
    expect(filterOrders(list, 'CANCELED')).toEqual([]);
  });

  it('플랜은 정렬 순서대로, 같으면 코드순으로 정렬한다', () => {
    const plans = [{ code: 'MAX', sortOrder: 30 }, { code: 'BASIC', sortOrder: 10 }, { code: 'PRO', sortOrder: 20 }];
    expect(sortPlans(plans).map((p) => p.code)).toEqual(['BASIC', 'PRO', 'MAX']);
    expect(plans[0].code).toBe('MAX');
    expect(sortPlans([{ code: 'B' }, { code: 'A' }, { code: 'C', sortOrder: -1 }]).map((p) => p.code)).toEqual(['C', 'A', 'B']);
  });
});
