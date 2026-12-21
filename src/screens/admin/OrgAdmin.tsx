import { useState } from 'react';
import type { OrgApi } from '../../iam/orgApi';
import { Invitations } from './Invitations';
import { Members } from './Members';
import { Plans } from './Plans';
import { Roles } from './Roles';

const TABS = [
  { id: 'members', label: '구성원' },
  { id: 'invitations', label: '초대' },
  { id: 'roles', label: '역할' },
  { id: 'plans', label: '플랜' },
] as const;

type Tab = (typeof TABS)[number]['id'];

/** 선택한 조직의 구성원·초대·역할·플랜(구매 요청 포함) 관리 (조직 OWNER/ADMIN 또는 운영자) */
export function OrgAdmin({ api, orgId, system }: { api: OrgApi; orgId: string; system?: boolean }) {
  const [tab, setTab] = useState<Tab>('members');
  return (
    <div>
      <nav>
        {TABS.map((t) => (
          <button key={t.id} aria-pressed={tab === t.id} onClick={() => setTab(t.id)} style={{ marginRight: 4 }}>{t.label}</button>
        ))}
      </nav>
      {/* 조직을 바꾸면 화면 상태를 새로 시작한다 */}
      <div key={`${orgId}:${tab}`}>
        {tab === 'members' && <Members api={api} orgId={orgId} />}
        {tab === 'invitations' && <Invitations api={api} orgId={orgId} />}
        {tab === 'roles' && <Roles api={api} orgId={orgId} />}
        {tab === 'plans' && <Plans api={api} orgId={orgId} system={system} />}
      </div>
    </div>
  );
}
