import { describe, expect, it } from 'vitest';
import { managementMenu, visibleManagement } from './management';
import type { MyOrg } from './iam/types';
import { serviceMenu, serviceState } from './services';

const game = serviceMenu.find((s) => s.id === 'game')!;
const team = (role: MyOrg['role']): MyOrg => ({ id: 'o', name: '팀', kind: 'CUSTOMER', status: 'ACTIVE', role });
const ids = (services: string[], teams: MyOrg[]) => visibleManagement(services, teams).map((m) => m.id);

describe('serviceState', () => {
  it('게임은 GAME 서비스 권한이 있어야 열리고, 없으면 잠긴다', () => {
    expect(serviceState(game, [game.requires!])).toBe('open');
    expect(serviceState(game, [])).toBe('locked');
  });

  it('팀 관리는 서비스 목록에 없다', () => {
    expect(serviceMenu.some((s) => s.title === '팀 관리')).toBe(false);
    expect(managementMenu.some((m) => m.id === 'team-admin')).toBe(true);
  });
});

describe('visibleManagement', () => {
  it('팀 관리는 팀의 소유자에게만 보인다', () => {
    expect(ids([], [team('OWNER')])).toEqual(['team-admin']);
    expect(ids([], [team('MEMBER'), team('OWNER')])).toEqual(['team-admin']);
    expect(ids([], [team('ADMIN')])).toEqual([]);
    expect(ids([], [team('MEMBER')])).toEqual([]);
    expect(ids([], [])).toEqual([]);
    // 운영 조직(SYSTEM)의 소유자에게는 팀 관리가 보이지 않는다
    expect(ids([], [{ ...team('OWNER'), kind: 'SYSTEM' }])).toEqual([]);
  });

  it('IAM 운영은 IAM 서비스 권한이 있을 때만 보인다', () => {
    expect(ids(['IAM'], [])).toEqual(['iam-admin']);
    expect(ids(['IAM'], [team('OWNER')])).toEqual(['team-admin', 'iam-admin']);
    expect(ids(['GAME'], [team('OWNER')])).toEqual(['team-admin']);
  });
});

describe('게임 서비스 카드', () => {
  it('환경변수의 서비스 코드를 이름으로 쓰고 로비라는 말을 쓰지 않는다', async () => {
    const { GAME_SERVICE } = await import('./config');
    const game = serviceMenu.find((s) => s.id === 'game')!;
    expect(game.title).toBe(GAME_SERVICE);
    expect(game.title + game.description).not.toContain('로비');
  });
});
