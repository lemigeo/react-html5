import { sortPlans } from '../iam/purchaseRequests';
import type { Plan, PlanService } from '../iam/types';

/** 로그인 전 화면에 보여 줄 플랜 한 장. IAM 플랜 카탈로그(/api/plans)나 아래 기본 안내에서 만든다. */
export interface PlanCard {
  key: string;
  name: string;
  summary: string;
  features: string[];
  featured?: boolean;
}

/**
 * IAM의 /api/plans는 로그인이 필요해서 로그인 전에는 받을 수 없다.
 * 그때 보여 주는 안내 문구이며, 실제 플랜 이름·가격과는 무관하다. 구성은 IAM이 지원하는 기능(좌석, 역할, 서비스별 사용 시간)에 맞췄다.
 */
export const defaultPlans: PlanCard[] = [
  {
    key: 'solo',
    name: '혼자 놀기',
    summary: '혼자서 게임 로비를 둘러보고 싶을 때',
    features: ['게임 로비 입장', '연습방에서 봇과 대결', '팀 없이도 시작'],
  },
  {
    key: 'team',
    name: '친구들과',
    summary: '함께 놀 팀을 만들고 싶을 때',
    features: ['팀 만들기와 구성원 초대', '좌석을 나눠 주고 거두기', '역할로 쓸 수 있는 서비스 정하기'],
    featured: true,
  },
  {
    key: 'org',
    name: '모임·회사',
    summary: '여러 팀과 구성원을 관리할 때',
    features: ['여러 팀 관리', '서비스별 사용 시간 한도', '관리자·멤버 권한 구분'],
  },
];

/** 초 단위 시간을 "1시간", "30분"처럼 읽기 쉽게 바꾼다. */
export function formatSeconds(seconds: number): string {
  if (seconds % 3600 === 0) return `${seconds / 3600}시간`;
  if (seconds % 60 === 0) return `${seconds / 60}분`;
  return `${seconds}초`;
}

export function describeQuota(service: PlanService): string {
  const parts: string[] = [];
  if (service.hourlySeconds) parts.push(`1시간에 ${formatSeconds(service.hourlySeconds)}`);
  if (service.dailySeconds) parts.push(`하루 ${formatSeconds(service.dailySeconds)}`);
  return parts.length ? parts.join(', ') : '사용 시간 제한 없음';
}

/** IAM 플랜 목록을 화면용 카드로 바꾼다. 서비스 코드는 이름 표에 있으면 이름으로 바꾼다. */
export function toCards(plans: Plan[], serviceNames: Record<string, string> = {}): PlanCard[] {
  return sortPlans(plans)
    .filter((p) => p.status === 'ACTIVE')
    .map((p, i, all) => ({
      key: p.code,
      name: p.name,
      summary: `${p.services.length}개 서비스를 쓸 수 있어요`,
      features: p.services.map((s) => `${serviceNames[s.serviceCode] ?? s.serviceCode}: ${describeQuota(s)}`),
      featured: all.length >= 3 && i === 1,
    }));
}
