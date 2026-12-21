import type { ReactNode } from 'react';
import { Arcade } from './arcade/Arcade';
import { GameIcon } from './brand/icons';
import { GAME_SERVICE } from './config';
import type { IamClient, Session } from './iam/iamClient';
import type { OrgApi } from './iam/orgApi';
import type { MyOrg } from './iam/types';

export interface ServiceContext {
  session: Session;
  orgApi: OrgApi;
  iam: IamClient;
  /** 홈에서 고른 팀. 팀이 없으면 undefined */
  team?: MyOrg;
  /** 서비스 화면에서 홈으로 돌아간다 */
  onExit?: () => void;
  /** 서비스가 진행 중이라 다른 기능(홈 이동 등)을 막아야 하면 true */
  onLock?: (locked: boolean) => void;
}

/** 홈에 카드로 보이는 서비스 하나. IAM 서비스 하나에 대응한다. 팀 관리 같은 관리 화면은 서비스가 아니라 management.tsx 에 있다. */
export interface ServiceMenuItem {
  id: string;
  title: string;
  description: string;
  icon: () => ReactNode;
  /** 아이콘 배경과 글자색 */
  accent: { background: string; color: string };
  /** 이 항목을 쓰려면 필요한 IAM 서비스 코드. 없으면 누구나 연다. */
  requires?: string;
  render: (ctx: ServiceContext) => ReactNode;
}

/** 서비스 목록: 새 서비스는 여기에 항목을 추가한다. 게임은 GAME 서비스 하나로 존재하고, 서비스 이름은 환경변수(VITE_GAME_SERVICE_CODE)의 코드를 그대로 쓰고, 같은 이름의 게임이 있으면 카드를 누르면 그 게임의 방 목록 화면으로 바로 들어간다. */
export const serviceMenu: ServiceMenuItem[] = [
  {
    id: 'game',
    title: GAME_SERVICE,
    description: '방을 만들고 친구들과 함께 즐겨요.',
    icon: GameIcon,
    accent: { background: '#e5f9d0', color: 'var(--green-dark)' },
    requires: GAME_SERVICE,
    render: ({ session, iam, onExit, onLock }) => <Arcade session={session} iam={iam} service={GAME_SERVICE} onExit={onExit} onLock={onLock} />,
  },
];

export type ServiceState = 'open' | 'locked';

/** 이 사용자에게 서비스 카드를 어떻게 보여 줄지: 열림, 권한 없음(잠김) */
export function serviceState(item: ServiceMenuItem, services: string[]): ServiceState {
  if (item.requires && !services.includes(item.requires)) return 'locked';
  return 'open';
}
