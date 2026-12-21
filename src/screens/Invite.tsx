import { useEffect, useState, type FormEvent } from 'react';
import { messageOf } from '../iam/messages';
import type { OrgApi } from '../iam/orgApi';
import type { InvitationPreview } from '../iam/types';
import { AuthLayout } from './AuthLayout';

/** 초대 메일 링크(/invite?token=...)로 들어왔을 때 보여주는 화면. 계정이 없으면 비밀번호를 정한다. */
export function Invite({ api, token }: { api: OrgApi; token: string }) {
  const [preview, setPreview] = useState<InvitationPreview | null>(null);
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    api.previewInvitation(token).then(setPreview).catch((e) => setMessage(messageOf(e)));
  }, [api, token]);

  const accept = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await api.acceptInvitation(token, preview?.accountExists ? undefined : password);
      setDone(true);
      setMessage('');
    } catch (e) {
      setMessage(messageOf(e));
    }
  };

  if (done) {
    return (
      <AuthLayout title="참여 완료">
        <p role="status">{preview?.organization} 조직에 참여했습니다.</p>
        <p className="center"><a href="/">로그인 화면으로</a></p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={preview ? `${preview.organization} 조직 초대` : '초대'}>
      {message && <p role="alert">{message}</p>}
      {preview && (
        <form onSubmit={accept}>
          <p>{preview.email} ({preview.role})</p>
          {!preview.accountExists && (
            <p>
              <input style={{ width: '100%' }}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="사용할 비밀번호 (10~72자)"
                autoComplete="new-password"
              />
            </p>
          )}
          <button className="btn btn-primary btn-big btn-block" disabled={!preview.accountExists && password.length < 10}>초대 수락</button>
        </form>
      )}
    </AuthLayout>
  );
}
