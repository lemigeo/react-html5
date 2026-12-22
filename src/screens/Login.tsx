import { useState, type FormEvent } from 'react';
import { AuthLayout } from './AuthLayout';

interface Props {
  mode: 'login' | 'register';
  onModeChange: (mode: 'login' | 'register') => void;
  onLogin: (email: string, password: string) => Promise<void>;
  onRegister: (email: string, password: string) => Promise<void>;
  /** 로고를 눌렀을 때(메인 페이지로) */
  onHome?: () => void;
  /** 화면 위쪽에 보여 줄 안내·오류 */
  notice?: string;
  /** 가입 완료 같은 안내(오류가 아님) */
  info?: string;
}

export function Login({ mode, onModeChange, onLogin, onRegister, onHome, notice, info }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await (mode === 'login' ? onLogin : onRegister)(email.trim(), password);
    } catch {
      // 오류 표시는 호출한 쪽에서 한다.
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title={mode === 'login' ? '다시 만나서 반가워요' : '계정 만들기'} onHome={onHome}>
      {info && <p role="status">{info}</p>}
      {notice && <p role="alert">{notice}</p>}
      <form onSubmit={submit}>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="이메일" autoComplete="username" aria-label="이메일" />
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={mode === 'register' ? '비밀번호 (10~72자)' : '비밀번호'}
          aria-label="비밀번호"
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
        />
        <button className="btn btn-primary btn-big btn-block" disabled={busy || !email.trim() || !password}>
          {mode === 'login' ? '로그인' : '가입하기'}
        </button>
      </form>
      <p className="center" style={{ marginTop: 16 }}>
        {mode === 'login' ? '처음이세요? ' : '이미 계정이 있나요? '}
        <a href="#" onClick={(e) => { e.preventDefault(); onModeChange(mode === 'login' ? 'register' : 'login'); }}>
          {mode === 'login' ? '가입하기' : '로그인'}
        </a>
      </p>
    </AuthLayout>
  );
}
