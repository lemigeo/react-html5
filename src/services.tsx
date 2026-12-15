import type { ReactNode } from 'react';
import { Arcade } from './arcade/Arcade';
import { GAME_SERVICE } from './config';
import type { IamClient, Session } from './iam/iamClient';
import type { OrgApi } from './iam/orgApi';
import { Console } from './screens/Console';

export interface ServiceContext {
  session: Session;
  orgApi: OrgApi;
  iam: IamClient;
}

/** 로그인 뒤 상단 메뉴의 한 항목. IAM 서비스 하나(또는 관리 화면)에 대응한다. */
export interface ServiceMenuItem {
  id: string;
  label: string;
  /** 이 항목을 쓰려면 필요한 IAM 서비스 코드. 없으면 누구나 연다. */
  requires?: string;
  render: (ctx: ServiceContext) => ReactNode;
}

/** 서비스 목록: 새 서비스는 여기에 항목을 추가한다. 게임은 GAME 서비스 하나로 존재하고, 그 안에서 여러 게임이 아케이드로 붙는다. */
export const serviceMenu: ServiceMenuItem[] = [
  { id: 'game', label: '게임', requires: GAME_SERVICE, render: ({ session, iam }) => <Arcade session={session} iam={iam} /> },
  { id: 'console', label: '관리', render: ({ session, orgApi }) => <Console api={orgApi} operator={session.services.includes('IAM')} /> },
];
