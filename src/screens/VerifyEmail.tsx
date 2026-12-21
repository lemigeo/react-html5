import { useEffect, useState } from 'react';
import type { IamClient } from '../iam/iamClient';
import { messageOf } from '../iam/messages';
import { AuthLayout } from './AuthLayout';

// 토큰은 1회용이라 StrictMode의 이중 실행에서도 요청은 토큰당 한 번만 보낸다.
const requests = new Map<string, Promise<void>>();

/** 인증 메일 링크(/verify-email?token=...)로 들어왔을 때 보여주는 화면. */
export function VerifyEmail({ iam, token }: { iam: IamClient; token: string }) {
  const [result, setResult] = useState('인증 중입니다...');

  useEffect(() => {
    if (!requests.has(token)) requests.set(token, iam.verifyEmail(token));
    requests
      .get(token)!
      .then(() => setResult('이메일 인증이 완료되었습니다. 로그인해 주세요.'))
      .catch((e) => setResult(messageOf(e)));
  }, [iam, token]);

  return (
    <AuthLayout title="이메일 인증">
      <p role="status">{result}</p>
      <p className="center"><a href="/">로그인 화면으로</a></p>
    </AuthLayout>
  );
}
