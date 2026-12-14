import { useState, type FormEvent } from 'react';
import type { OrgApi } from '../../iam/orgApi';
import { attempt, useLoad } from '../../iam/useLoad';
import { Msg } from './Msg';

/** 역할은 조직이 계약한 플랜에 포함된 서비스만 담을 수 있다. */
export function Roles({ api, orgId }: { api: OrgApi; orgId: string }) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const { data, error, reload } = useLoad(async () => {
    const [roles, services] = await Promise.all([api.roles(orgId), api.availableServices(orgId)]);
    return { roles, services };
  }, [orgId]);

  const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void attempt(
      () => api.createRole(orgId, code.trim().toUpperCase(), name.trim(), picked),
      () => {
        setCode('');
        setName('');
        setPicked([]);
        reload();
      },
      setMessage,
    );
  };

  return (
    <section>
      <h3>역할</h3>
      <Msg text={message || error} />
      {data && data.services.length === 0 && <p>역할에 넣을 수 있는 서비스가 없습니다. 먼저 플랜을 구매하세요.</p>}
      <form onSubmit={submit}>
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="코드 (예: GAME_USER)" aria-label="역할 코드" />{' '}
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="이름" aria-label="역할 이름" />{' '}
        {data?.services.map((s) => (
          <label key={s.code} style={{ marginRight: 8 }}>
            <input type="checkbox" checked={picked.includes(s.code)} onChange={() => setPicked(toggle(picked, s.code))} /> {s.name}
          </label>
        ))}
        <button disabled={!code.trim() || !name.trim()}>역할 만들기</button>
      </form>
      {data && (
        <table>
          <thead>
            <tr><th>코드</th><th>이름</th><th>서비스</th><th /></tr>
          </thead>
          <tbody>
            {data.roles.map((r) => (
              <tr key={r.id}>
                <td>{r.code}</td>
                <td>{r.name}</td>
                <td>
                  {data.services.map((s) => (
                    <label key={s.code} style={{ marginRight: 8 }}>
                      <input
                        type="checkbox"
                        aria-label={`${r.code} ${s.code}`}
                        checked={r.services.includes(s.code)}
                        onChange={() => void attempt(() => api.updateRoleServices(orgId, r.id, toggle(r.services, s.code)), reload, setMessage)}
                      />{' '}
                      {s.name}
                    </label>
                  ))}
                </td>
                <td>
                  <button onClick={() => void attempt(() => api.deleteRole(orgId, r.id), reload, setMessage)}>삭제</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
