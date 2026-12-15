import { useState } from 'react';
import type { IamClient, Session } from '../iam/iamClient';
import { arcadeGames } from './registry';
import type { ArcadeGame } from './types';
import '../games/sanctum/sanctum.css';

interface Props {
  session: Session;
  iam: Pick<IamClient, 'accessToken'>;
  games?: ArcadeGame[];
}

/** 게임 서비스의 메인 페이지: 붙어 있는 게임을 고르고, 고른 게임 화면을 보여 준다. */
export function Arcade({ session, iam, games = arcadeGames }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const game = games.find((g) => g.id === selected);

  if (game) return <game.Screen session={session} iam={iam} onExit={() => setSelected(null)} />;
  return (
    <section>
      <h2>아케이드</h2>
      {games.length === 0 ? (
        <p>등록된 게임이 없습니다.</p>
      ) : (
        <ul className="arcade">
          {games.map((g) => (
            <li key={g.id}>
              <button className="card" onClick={() => setSelected(g.id)}>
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
