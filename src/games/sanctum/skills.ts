import type { Skill } from './protocol';

// games/sanctum/skills.go 의 값. 서버가 바뀌면 같이 바꾼다(화면 표시용이며 판정은 서버가 한다).
export interface SkillInfo {
  label: string;
  damage: number;
  /** 사용 뒤 그 캐릭터의 턴이 이만큼 지나야 다시 쓸 수 있다 */
  cooldown: number;
  summary: string;
}

export const SKILL_ORDER: Skill[] = ['strike', 'diagonal', 'smite'];

export const SKILLS: Record<Skill, SkillInfo> = {
  strike: { label: '타격', damage: 10, cooldown: 2, summary: '주변 8칸' },
  diagonal: { label: '대각선', damage: 15, cooldown: 4, summary: '네 대각선 끝까지' },
  smite: { label: '강타', damage: 30, cooldown: 5, summary: '고른 한 칸' },
};

