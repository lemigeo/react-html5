import { useEffect, useState } from 'react';
import { Dango, Logo, SERVICE_NAME } from '../brand/Dango';
import { GameIcon, TeamIcon } from '../brand/icons';
import { defaultPlans, toCards, type PlanCard } from './plans';
import type { Plan } from '../iam/types';

interface Props {
  onLogin: () => void;
  onRegister: () => void;
  /** 로그인 없이 받을 수 있는 플랜 목록. 받을 수 없으면(401 등) 기본 안내를 보여 준다. */
  loadPlans?: () => Promise<Plan[]>;
}

/** 로그인 전 메인 페이지: 서비스와 플랜을 소개한다. */
export function Landing({ onLogin, onRegister, loadPlans }: Props) {
  const [plans, setPlans] = useState<PlanCard[]>(defaultPlans);

  useEffect(() => {
    if (!loadPlans) return;
    let alive = true;
    loadPlans()
      .then((list) => {
        const cards = toCards(list, { GAME: '게임 로비' });
        if (alive && cards.length > 0) setPlans(cards);
      })
      .catch(() => {
        // 로그인이 필요해서 받지 못하면 기본 안내를 그대로 둔다.
      });
    return () => {
      alive = false;
    };
  }, [loadPlans]);

  return (
    <>
      <header className="bar">
        <div className="bar-in">
          <Logo />
          <span className="spacer" />
          <button className="btn-ghost" onClick={onLogin}>로그인</button>
          <button className="btn btn-primary" onClick={onRegister}>시작하기</button>
        </div>
      </header>
      <main className="page">
        <section className="hero">
          <div>
            <h1>
              함께 놀고, 함께 꾸리는<br />
              <em>{SERVICE_NAME}</em>
            </h1>
            <p className="lead">팀을 만들고 친구를 초대해서 게임 로비에서 만나요. 한 번 로그인하면 쓸 수 있는 서비스가 한곳에 모여요.</p>
            <div className="cta">
              <button className="btn btn-primary btn-big" onClick={onRegister}>무료로 시작하기</button>
              <button className="btn btn-blue btn-big" onClick={onLogin}>이미 계정이 있어요</button>
            </div>
          </div>
          <div className="art">
            <Dango size={220} />
          </div>
        </section>

        <section className="section" aria-labelledby="services">
          <h2 id="services">이런 서비스를 쓸 수 있어요</h2>
          <ul className="grid">
            <li>
              <div className="tile static">
                <h3>
                  <span className="ico" style={{ background: '#e5f9d0', color: 'var(--green-dark)' }}><GameIcon /></span>
                  게임 로비
                </h3>
                <p>여러 게임이 모인 로비에서 방을 만들고 친구들과 한 판 즐겨요.</p>
              </div>
            </li>
            <li>
              <div className="tile static">
                <h3>
                  <span className="ico" style={{ background: '#ddf4ff', color: 'var(--blue-dark)' }}><TeamIcon /></span>
                  팀 관리
                </h3>
                <p>구성원을 초대하고 역할과 좌석으로 누가 무엇을 쓸 수 있는지 정해요.</p>
              </div>
            </li>
          </ul>
        </section>

        <section className="section" aria-labelledby="plans">
          <h2 id="plans">플랜 소개</h2>
          <ul className="grid">
            {plans.map((plan) => (
              <li key={plan.key}>
                <div className={`tile static plan${plan.featured ? ' featured' : ''}`}>
                  <span className="name">{plan.name}</span>
                  {plan.featured && <span className="badge">인기</span>}
                  <p>{plan.summary}</p>
                  <ul>
                    {plan.features.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                </div>
              </li>
            ))}
          </ul>
          <p className="sub" style={{ marginTop: 12 }}>플랜은 팀 단위로 가입하고, 구성원마다 좌석을 나눠 줍니다.</p>
        </section>

        <footer className="foot">© {SERVICE_NAME}</footer>
      </main>
    </>
  );
}
