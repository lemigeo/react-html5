import { useEffect, useState } from 'react';
import type { OrgApi } from '../iam/orgApi';
import { useLoad } from '../iam/useLoad';
import { OrgAdmin } from './admin/OrgAdmin';
import { Operator } from './admin/Operator';

interface Props {
  api: OrgApi;
  /** 로그인한 사용자가 IAM 운영자인지 */
  operator: boolean;
  /** 처음에 고를 조직(홈에서 고른 팀) */
  initialOrgId?: string;
}

/** 관리 화면. 소유자는 자기 조직을, 운영자는 모든 조직을 고른다. 운영 기능은 운영자에게만 보인다. */
export function Console({ api, operator, initialOrgId }: Props) {
  const [view, setView] = useState<'org' | 'operator'>('org');
  const [orgId, setOrgId] = useState(initialOrgId ?? '');
  const { data: orgs, error } = useLoad(async () => {
    if (operator) return api.adminOrgs();
    return (await api.myOrgs()).filter((o) => o.role === 'OWNER' && o.kind !== 'SYSTEM'); // 팀 관리는 고객 팀의 소유자에게만 보인다(운영 조직은 'IAM 운영'에서 다룬다)
  }, [operator]);

  useEffect(() => {
    if (orgs && !orgs.some((o) => o.id === orgId)) setOrgId(orgs[0]?.id ?? '');
  }, [orgs, orgId]);

  return (
    <div>
      {operator && (
        <nav>
          <button aria-pressed={view === 'org'} onClick={() => setView('org')} style={{ marginRight: 4 }}>조직 관리</button>
          <button aria-pressed={view === 'operator'} onClick={() => setView('operator')}>운영</button>
        </nav>
      )}
      {view === 'operator' && operator ? (
        <Operator api={api} />
      ) : (
        <>
          {error && <p role="alert">{error}</p>}
          {orgs && orgs.length === 0 && <p>관리할 수 있는 조직이 없습니다.</p>}
          {orgs && orgs.length > 0 && (
            <>
              <p>
                <select value={orgId} onChange={(e) => setOrgId(e.target.value)} aria-label="조직 선택">
                  {orgs.map((o) => (
                    <option key={o.id} value={o.id}>{o.name}</option>
                  ))}
                </select>
              </p>
              {orgId && <OrgAdmin api={api} orgId={orgId} system={orgs.find((o) => o.id === orgId)?.kind === 'SYSTEM'} />}
            </>
          )}
        </>
      )}
    </div>
  );
}
