import type { ReactNode } from 'react';
import { TeamIcon } from './brand/icons';
import type { MyOrg } from './iam/types';
import { Console } from './screens/Console';
import type { ServiceContext } from './services';

/** 서비스가 아닌 관리 영역의 항목. 서비스 카드와 따로 '관리' 영역에 보인다. */
export interface ManagementItem {
  id: string;
  title: string;
  description: string;
  icon: () => ReactNode;
  accent: { background: string; color: string };
  /** 이 사용자에게 보여 줄지 */
  visible: (services: string[], teams: MyOrg[]) => boolean;
  render: (ctx: ServiceContext) => ReactNode;
}

/**
 * 관리 항목:
 * - 팀 관리: 고객 팀의 소유자(OWNER)에게만 보인다(운영 조직 소유자는 제외). 구성원·초대·역할·플랜 구매 요청을 다룬다. (서버는 ADMIN 도 허용하지만 화면에는 소유자에게만 노출한다.)
 * - IAM 운영: IAM 운영자에게만 보인다. 조직·서비스·플랜·서브플랜·주문(승인/거절)을 다룬다.
 */
export const managementMenu: ManagementItem[] = [
  {
    id: 'team-admin',
    title: '팀 관리',
    description: '구성원 초대, 역할, 플랜 구매와 좌석을 관리해요.',
    icon: TeamIcon,
    accent: { background: '#ddf4ff', color: 'var(--blue-dark)' },
    visible: (_services, teams) => teams.some((t) => t.role === 'OWNER' && t.kind !== 'SYSTEM'),
    render: ({ orgApi, team }) => <Console api={orgApi} operator={false} initialOrgId={team?.role === 'OWNER' ? team.id : undefined} />,
  },
  {
    id: 'iam-admin',
    title: 'IAM 운영',
    description: '조직, 서비스, 플랜과 기간별 가격, 구매 주문을 운영해요.',
    icon: TeamIcon,
    accent: { background: '#fff0cc', color: '#a56a00' },
    visible: (services) => services.includes('IAM'),
    render: ({ orgApi }) => <Console api={orgApi} operator />,
  },
];

export const visibleManagement = (services: string[], teams: MyOrg[]): ManagementItem[] =>
  managementMenu.filter((m) => m.visible(services, teams));
