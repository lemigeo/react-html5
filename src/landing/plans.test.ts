import { describe, expect, it } from 'vitest';
import { describeQuota, formatSeconds, toCards } from './plans';

describe('플랜 표시', () => {
  it('초를 시간·분·초로 읽기 쉽게 바꾼다', () => {
    expect(formatSeconds(7200)).toBe('2시간');
    expect(formatSeconds(1800)).toBe('30분');
    expect(formatSeconds(45)).toBe('45초');
  });

  it('쿼터가 없으면 제한 없음이라고 한다', () => {
    expect(describeQuota({ serviceCode: 'GAME', hourlySeconds: null, dailySeconds: null })).toBe('사용 시간 제한 없음');
    expect(describeQuota({ serviceCode: 'GAME', hourlySeconds: 1800, dailySeconds: 7200 })).toBe('1시간에 30분, 하루 2시간');
  });

  it('ACTIVE 플랜만 카드로 만들고 서비스 이름을 붙인다', () => {
    const cards = toCards(
      [
        { code: 'A', name: '기본', status: 'ACTIVE', services: [{ serviceCode: 'GAME', hourlySeconds: 3600, dailySeconds: null }] },
        { code: 'B', name: '옛 플랜', status: 'RETIRED', services: [] },
      ],
      { GAME: '게임 로비' },
    );
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ key: 'A', name: '기본', features: ['게임 로비: 1시간에 1시간'] });
  });
});
