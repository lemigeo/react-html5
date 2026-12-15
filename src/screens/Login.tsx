import { useState, type FormEvent } from 'react';

interface Props {
  onLogin: (email: string, password: string) => Promise<void>;
  onRegister: (email: string, password: string) => Promise<void>;
}

export function Login({ onLogin, onRegister }: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await (mode === 'login' ? onLogin : onRegister)(email.trim(), password);
      if (mode === 'register') setMode('login');
    } catch {
      // 오류 표시는 호출한 쪽에서 한다.
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit}>
      <h2>{mode === 'login' ? '로그인' : '가입'}</h2>
      <p>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="이메일" autoComplete="username" />
      </p>
      <p>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={mode === 'register' ? '비밀번호 (10~72자)' : '비밀번호'}
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
        />
      </p>
      <button disabled={busy || !email.trim() || !password}>{mode === 'login' ? '로그인' : '가입'}</button>{' '}
      <button type="button" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
        {mode === 'login' ? '가입하기' : '로그인으로'}
      </button>
    </form>
  );
}
