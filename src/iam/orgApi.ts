import type { IamClient } from './iamClient';
import type {
  ContractPlan, Invitation, InvitationPreview, Member, MyOrg, OrgRole, OrgSummary, Plan, PlanFeature, PurchasePeriod, PurchaseRequest, PurchaseRequestStatus, RoleView, SubPlan, Seat, ServiceInfo, ServiceOption,
} from './types';

const q = encodeURIComponent;

/** 조직 관리자(/api/orgs/...)와 운영자(/api/admin/...) API 호출 모음 */
export function createOrgApi(iam: IamClient) {
  const r = iam.request;
  return {
    // 조직 관리자
    myOrgs: (): Promise<MyOrg[]> => r('/orgs'),
    members: (org: string): Promise<Member[]> => r(`/orgs/${org}/members`),
    invitations: (org: string): Promise<Invitation[]> => r(`/orgs/${org}/invitations`),
    invite: (org: string, email: string, role: OrgRole) => r(`/orgs/${org}/invitations`, 'POST', { email, role }),
    revokeInvitation: (org: string, id: number) => r(`/orgs/${org}/invitations/${id}`, 'DELETE'),
    availableServices: (org: string): Promise<ServiceOption[]> => r(`/orgs/${org}/services`),
    roles: (org: string): Promise<RoleView[]> => r(`/orgs/${org}/roles`),
    createRole: (org: string, code: string, name: string, services: string[]) =>
      r(`/orgs/${org}/roles`, 'POST', { code, name, services }),
    updateRoleServices: (org: string, role: number, services: string[]) =>
      r(`/orgs/${org}/roles/${role}`, 'PATCH', { services }),
    deleteRole: (org: string, role: number) => r(`/orgs/${org}/roles/${role}`, 'DELETE'),
    memberRoles: (org: string, member: string): Promise<RoleView[]> => r(`/orgs/${org}/members/${member}/roles`),
    assignRole: (org: string, member: string, role: number) => r(`/orgs/${org}/members/${member}/roles/${role}`, 'PUT'),
    revokeRole: (org: string, member: string, role: number) => r(`/orgs/${org}/members/${member}/roles/${role}`, 'DELETE'),
    catalog: (): Promise<Plan[]> => r('/plans'),
    contractPlans: (org: string): Promise<ContractPlan[]> => r(`/orgs/${org}/contract-plans`),
    purchase: (org: string, planCode: string, seatCount: number) =>
      r(`/orgs/${org}/contract-plans`, 'POST', { planCode, seatCount }),
    planFeatures: (): Promise<PlanFeature[]> => r('/plan-features'),
    subPlans: (): Promise<SubPlan[]> => r('/sub-plans'),
    purchaseRequests: (org: string): Promise<PurchaseRequest[]> => r(`/orgs/${org}/purchase-requests`),
    requestPurchase: (org: string, planCode: string, seatCount: number, period: PurchasePeriod, note?: string): Promise<PurchaseRequest> =>
      r(`/orgs/${org}/purchase-requests`, 'POST', { planCode, seatCount, period, note: note?.trim() || undefined }),
    cancelPurchaseRequest: (org: string, id: number): Promise<PurchaseRequest> => r(`/orgs/${org}/purchase-requests/${id}`, 'DELETE'),
    changeSeatCount: (org: string, id: number, seatCount: number) =>
      r(`/orgs/${org}/contract-plans/${id}`, 'PATCH', { seatCount }),
    seats: (org: string, id: number): Promise<Seat[]> => r(`/orgs/${org}/contract-plans/${id}/seats`),
    assignSeat: (org: string, id: number, member: string) => r(`/orgs/${org}/contract-plans/${id}/seats/${member}`, 'PUT'),
    releaseSeat: (org: string, id: number, member: string) => r(`/orgs/${org}/contract-plans/${id}/seats/${member}`, 'DELETE'),

    // 운영자 (IAM 서비스 권한)
    adminOrgs: (): Promise<OrgSummary[]> => r('/admin/organizations'),
    createOrg: (name: string): Promise<OrgSummary> => r('/admin/organizations', 'POST', { name }),
    adminPurchaseRequests: (status?: PurchaseRequestStatus): Promise<PurchaseRequest[]> =>
      r(`/admin/purchase-requests${status ? `?status=${status}` : ''}`),
    approvePurchaseRequest: (id: number, note?: string): Promise<PurchaseRequest> =>
      r(`/admin/purchase-requests/${id}/approve`, 'POST', { note: note?.trim() || undefined }),
    rejectPurchaseRequest: (id: number, note?: string): Promise<PurchaseRequest> =>
      r(`/admin/purchase-requests/${id}/reject`, 'POST', { note: note?.trim() || undefined }),
    setSubPlan: (plan: string, period: PurchasePeriod, price: number, currency = 'KRW'): Promise<SubPlan> =>
      r(`/admin/plans/${plan}/sub-plans/${period}`, 'PUT', { price, currency }),
    removeSubPlan: (plan: string, period: PurchasePeriod) => r(`/admin/plans/${plan}/sub-plans/${period}`, 'DELETE'),
    setPlanFeature: (plan: string, feature: string, limitValue: number | null): Promise<PlanFeature> =>
      r(`/admin/plans/${plan}/features/${feature}`, 'PUT', { limitValue }),
    removePlanFeature: (plan: string, feature: string) => r(`/admin/plans/${plan}/features/${feature}`, 'DELETE'),
    adminServices: (): Promise<ServiceInfo[]> => r('/admin/services'),
    createService: (code: string, name: string) => r('/admin/services', 'POST', { code, name }),
    updateService: (code: string, body: { name?: string; status?: string }) => r(`/admin/services/${code}`, 'PATCH', body),
    adminPlans: (): Promise<Plan[]> => r('/admin/plans'),
    createPlan: (code: string, name: string) => r('/admin/plans', 'POST', { code, name }),
    updatePlan: (code: string, body: { name?: string; status?: string; description?: string; sortOrder?: number }) => r(`/admin/plans/${code}`, 'PATCH', body),
    setPlanService: (plan: string, service: string, hourlySeconds: number | null, dailySeconds: number | null) =>
      r(`/admin/plans/${plan}/services/${service}`, 'PUT', { hourlySeconds, dailySeconds }),
    removePlanService: (plan: string, service: string) => r(`/admin/plans/${plan}/services/${service}`, 'DELETE'),

    // 초대 링크 (로그인 없이)
    previewInvitation: (token: string): Promise<InvitationPreview> => iam.anonymous(`/invitations/preview?token=${q(token)}`),
    acceptInvitation: (token: string, password?: string) => iam.anonymous('/invitations/accept', 'POST', { token, password }),
  };
}

export type OrgApi = ReturnType<typeof createOrgApi>;
