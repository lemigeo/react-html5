import { describe, expect, it } from 'vitest';
import { COLORS, DEFAULT_LOOK, FACES, SHAPES, lookOf, randomLook, sameLook, validLook } from './dango';
import { createMockLink } from './mockLink';

describe('당고 모양', () => {
  it('서버와 같은 개수(3/8/10)를 쓴다', () => {
    expect([SHAPES.length, FACES.length, COLORS.length]).toEqual([3, 8, 10]);
  });
  it('범위를 벗어난 값은 기본 모양으로 바꾼다', () => {
    expect(lookOf({ shape: 3, face: 0, color: 0 })).toEqual(DEFAULT_LOOK);
    expect(lookOf(undefined)).toEqual(DEFAULT_LOOK);
    expect(validLook({ shape: 2, face: 7, color: 9 })).toBe(true);
    expect(validLook({ shape: 3, face: 0, color: 0 })).toBe(false);
  });
  it('무작위 모양은 항상 범위 안이다', () => {
    for (const r of [0, 0.5, 0.999999]) expect(validLook(randomLook(() => r))).toBe(true);
  });
  it('같은 모양을 알아본다', () => {
    expect(sameLook({ shape: 1, face: 2, color: 3 }, { shape: 1, face: 2, color: 3 })).toBe(true);
    expect(sameLook({ shape: 1, face: 2, color: 3 }, { shape: 1, face: 2, color: 4 })).toBe(false);
  });
});

describe('목 연결의 모양 저장', () => {
  it('대기 단계에서 setLook 을 하면 방 알림에 내 모양이 실린다', async () => {
    const link = createMockLink({ me: '1', timing: { lobbyWait: 0 } });
    const rooms: { characters: { playerId: string; shape?: number; face?: number; color?: number }[] }[] = [];
    link.subscribe((e) => e.type === 'room' && rooms.push(e.noti));
    await link.createRoom('r', 2);
    await link.startGame();
    await link.setLook({ shape: 2, face: 5, color: 6 });
    const mine = rooms.at(-1)!.characters.find((c) => c.playerId === '1')!;
    expect([mine.shape, mine.face, mine.color]).toEqual([2, 5, 6]);
    link.close();
  });
});
