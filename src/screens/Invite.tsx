import { useEffect, useState, type FormEvent } from 'react';
import { messageOf } from '../iam/messages';
import type { OrgApi } from '../iam/orgApi';
import type { InvitationPreview } from '../iam/types';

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
      <section>
        <p>{preview?.organization} 조직에 참여했습니다.</p>
        <a href="/">로그인 화면으로</a>
      </section>
    );
  }

  return (
    <section>
      {message && <p role="alert">{message}</p>}
      {preview && (
        <form onSubmit={accept}>
          <h2>{preview.organization} 조직 초대</h2>
          <p>{preview.email} ({preview.role})</p>
          {!preview.accountExists && (
            <p>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="사용할 비밀번호 (10~72자)"
                autoComplete="new-password"
              />
            </p>
          )}
          <button disabled={!preview.accountExists && password.length < 10}>초대 수락</button>
        </form>
      )}
    </section>
  );
}
