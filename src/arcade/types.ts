import type { ComponentType } from 'react';
import type { IamClient, Session } from '../iam/iamClient';

export interface GameScreenProps {
  session: Session;
  /** 게임 서버에 넘길 access token 을 얻는 데 쓴다 */
  iam: Pick<IamClient, 'accessToken'>;
  /** 아케이드 메인 페이지로 돌아간다 */
  onExit: () => void;
  /** 게임이 진행 중이면 true: 호스트 화면은 홈 이동 같은 다른 기능을 막는다 */
  onLock?: (locked: boolean) => void;
}

/**
 * 아케이드에 붙는 게임 하나. id는 go-socket 의 게임 이름(-game 플래그, games/<이름>)과 같게 둔다.
 * 새 게임은 화면 컴포넌트를 만들고 registry.ts 에 한 줄 추가하면 아케이드 메뉴에 나타난다.
 */
export interface ArcadeGame {
  id: string;
  title: string;
  summary: string;
  players: string;
  Screen: ComponentType<GameScreenProps>;
}
