import type { ReactNode } from 'react';
import { Dango, Logo } from '../brand/Dango';

/** 로그인·가입·메일 인증·초대 수락 화면이 같이 쓰는 가운데 정렬 카드 */
export function AuthLayout({ title, children, onHome }: { title: string; children: ReactNode; onHome?: () => void }) {
  return (
    <>
      <header className="bar">
        <div className="bar-in">
          <Logo onClick={onHome ?? (() => (location.href = '/'))} />
        </div>
      </header>
      <main className="page auth">
        <div className="mascot-wrap"><Dango size={84} /></div>
        <div className="box">
          <h2>{title}</h2>
          {children}
        </div>
      </main>
    </>
  );
}
