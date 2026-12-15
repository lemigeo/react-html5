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
  services: PlanService[];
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
