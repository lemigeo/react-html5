import { useState, type FormEvent } from 'react';
import type { OrgApi } from '../../iam/orgApi';
import type { OrgRole } from '../../iam/types';
import { attempt, useLoad } from '../../iam/useLoad';
import { Msg } from './Msg';

export function Invitations({ api, orgId }: { api: OrgApi; orgId: string }) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<OrgRole>('MEMBER');
  const [message, setMessage] = useState('');
  const { data, error, reload } = useLoad(() => api.invitations(orgId), [orgId]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void attempt(
      () => api.invite(orgId, email.trim(), role),
      () => {
        setMessage(`${email.trim()} 로 초대 메일을 보냈습니다.`);
        setEmail('');
        reload();
      },
      setMessage,
    );
  };

  return (
    <section>
      <h3>초대</h3>
      <form onSubmit={submit}>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="초대할 이메일" aria-label="초대할 이메일" />{' '}
        <select value={role} onChange={(e) => setRole(e.target.value as OrgRole)} aria-label="조직 역할">
          <option value="MEMBER">MEMBER</option>
          <option value="ADMIN">ADMIN</option>
          <option value="OWNER">OWNER</option>
        </select>{' '}
        <button disabled={!email.trim()}>초대</button>
      </form>
      <Msg text={message || error} />
      {data && (
        <table>
          <thead>
            <tr><th>이메일</th><th>역할</th><th>상태</th><th>만료</th><th /></tr>
          </thead>
          <tbody>
            {data.map((i) => (
              <tr key={i.id}>
                <td>{i.email}</td>
                <td>{i.role}</td>
                <td>{i.status}</td>
                <td>{new Date(i.expiresAt).toLocaleDateString()}</td>
                <td>
                  {i.status === 'PENDING' && (
                    <button onClick={() => void attempt(() => api.revokeInvitation(orgId, i.id), reload, setMessage)}>취소</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
