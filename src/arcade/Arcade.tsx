import { useState } from 'react';
import type { IamClient, Session } from '../iam/iamClient';
import { arcadeGames } from './registry';
import type { ArcadeGame } from './types';
import '../games/sanctum/sanctum.css';

interface Props {
  session: Session;
  iam: Pick<IamClient, 'accessToken'>;
  games?: ArcadeGame[];
  /** 서비스 이름(IAM 서비스 코드). 같은 id 의 게임이 있으면 고르는 화면 없이 그 게임의 방 목록으로 바로 들어간다. */
  service?: string;
  /** 게임 화면에서 나갈 때(홈으로) */
  onExit?: () => void;
  /** 게임 진행 중에 호스트 화면의 다른 기능을 잠근다 */
  onLock?: (locked: boolean) => void;
}

/** 게임 서비스의 메인 페이지: 붙어 있는 게임을 고르고, 고른 게임 화면을 보여 준다. */
export function Arcade({ session, iam, games = arcadeGames, service, onExit, onLock }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const direct = service ? games.find((g) => g.id === service.toLowerCase()) : undefined;
  const game = direct ?? games.find((g) => g.id === selected);

  if (game) return <game.Screen session={session} iam={iam} onExit={direct && onExit ? onExit : () => setSelected(null)} onLock={onLock} />;
  return (
    <section>
      <h2>{service ?? '게임'}</h2>
      <p className="sub">할 게임을 골라 보세요.</p>
      {games.length === 0 ? (
        <p>등록된 게임이 없습니다.</p>
      ) : (
        <ul className="arcade">
          {games.map((g) => (
            <li key={g.id}>
              <button className="tile" onClick={() => setSelected(g.id)}>
                <h3>{g.title}</h3>
                <p>{g.summary}</p>
                <p>{g.players}</p>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
