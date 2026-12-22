/** kotlin-iam 응답 형식. UUID 와 시각은 문자열로 받는다. */
export type OrgRole = 'OWNER' | 'ADMIN' | 'MEMBER';

export interface MyOrg {
  id: string;
  name: string;
  kind: 'CUSTOMER' | 'SYSTEM';
  status: string;
  role: OrgRole;
}

export interface OrgSummary {
  id: string;
  name: string;
  kind: 'CUSTOMER' | 'SYSTEM';
  status: string;
}

export interface Member {
  id: string;
  userId: string;
  email: string;
  role: OrgRole;
  status: string;
}

export interface Invitation {
  id: number;
  email: string;
  role: OrgRole;
  status: 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED';
  expiresAt: string;
}

export interface RoleView {
  id: number;
  code: string;
  name: string;
  services: string[];
}

export interface ServiceOption {
  code: string;
  name: string;
}

export interface ServiceInfo extends ServiceOption {
  internalOnly: boolean;
  status: string;
}

export interface PlanService {
  serviceCode: string;
  hourlySeconds: number | null;
  dailySeconds: number | null;
}

export interface Plan {
  code: string;
  name: string;
  status: 'ACTIVE' | 'RETIRED';
  /** 플랜 설명(서버가 주면). 없을 수 있다 */
  description?: string | null;
  /** 목록 정렬 순서(작을수록 앞). 서버가 주지 않으면 0으로 본다 */
  sortOrder?: number;
  services: PlanService[];
}

export interface ContractPlan {
  id: number;
  contractNo: string;
  planCode: string;
  planName: string;
  seatCount: number;
  usedSeats: number;
  status: string;
  startsAt: string;
  /** 구매 기간이 끝나는 시각. 없으면 기간 제한 없음 */
  endsAt: string | null;
  services: PlanService[];
}

export type PurchasePeriod = 'DAY' | 'MONTH' | 'HALF_YEAR' | 'YEAR';

/** 플랜 기능 한도. MAX_USERS = 계약할 수 있는 좌석 수 상한. limitValue 가 null 이면 한도 없음 */
export interface PlanFeature {
  planCode: string;
  featureCode: string;
  limitValue: number | null;
}

/** 서브플랜: 플랜의 기간별 가격(좌석 1개당) */
export interface SubPlan {
  planCode: string;
  period: PurchasePeriod;
  price: number;
  currency: string;
}

export type PurchaseRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELED';

/** 플랜 구매 요청. 조직 관리자가 요청하고 운영자가 승인·거절한다. */
export interface PurchaseRequest {
  id: number;
  orgId: string;
  orgName: string;
  planCode: string;
  planName: string;
  seatCount: number;
  period: PurchasePeriod;
  /** 요청 시점의 좌석 1개당 가격과 좌석 수를 곱한 합계 */
  price: number;
  currency: string;
  totalPrice: number;
  status: PurchaseRequestStatus;
  requestedBy: string;
  requestedByEmail: string;
  requestNote: string | null;
  createdAt: string;
  decidedAt: string | null;
  decisionNote: string | null;
  contractPlanId: number | null;
}

export interface Seat {
  memberId: string;
  assignedAt: string;
}

export interface InvitationPreview {
  organization: string;
  email: string;
  role: OrgRole;
  accountExists: boolean;
}
