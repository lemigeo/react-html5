import { useState } from 'react';
import type { OrgApi } from '../../iam/orgApi';
import type { RoleView } from '../../iam/types';
import { attempt, useLoad } from '../../iam/useLoad';
import { Msg } from './Msg';

export function Members({ api, orgId }: { api: OrgApi; orgId: string }) {
  const [message, setMessage] = useState('');
  const { data, error, reload } = useLoad(async () => {
    const [members, roles] = await Promise.all([api.members(orgId), api.roles(orgId)]);
    const assigned: Record<string, RoleView[]> = {};
    await Promise.all(members.map(async (m) => (assigned[m.id] = await api.memberRoles(orgId, m.id))));
    return { members, roles, assigned };
  }, [orgId]);

  const run = (task: () => Promise<unknown>) => attempt(task, reload, setMessage);

  return (
    <section>
      <h3>구성원</h3>
      <Msg text={message || error} />
      {data && (
        <table>
          <thead>
            <tr><th>이메일</th><th>조직 역할</th><th>서비스 역할</th><th /></tr>
          </thead>
          <tbody>
            {data.members.map((m) => {
              const mine = data.assigned[m.id] ?? [];
              const addable = data.roles.filter((r) => !mine.some((x) => x.id === r.id));
              return (
                <tr key={m.id}>
                  <td>{m.email}</td>
                  <td>{m.role}</td>
                  <td>
                    {mine.map((r) => (
                      <span key={r.id} style={{ marginRight: 8 }}>
                        {r.name}{' '}
                        <button aria-label={`${m.email} ${r.name} 해제`} onClick={() => run(() => api.revokeRole(orgId, m.id, r.id))}>×</button>
                      </span>
                    ))}
                  </td>
                  <td>
                    {addable.length > 0 && (
                      <select
                        aria-label={`${m.email} 역할 부여`}
                        value=""
                        onChange={(e) => e.target.value && run(() => api.assignRole(orgId, m.id, Number(e.target.value)))}
                      >
                        <option value="">역할 부여...</option>
                        {addable.map((r) => (
                          <option key={r.id} value={r.id}>{r.name}</option>
                        ))}
                      </select>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
