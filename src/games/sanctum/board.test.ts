import { describe, expect, it } from 'vitest';
import { Board, generateBoard, sizeFor } from './board';

const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const plain = (size: number, extra: Partial<ConstructorParameters<typeof Board>[0]> = {}) => new Board({ size, mountains: [], fences: [], sanctums: [], ...extra });

describe('board', () => {
  it('sizeFor: 2명 5칸, 6명 9칸', () => {
    expect([2, 3, 4, 5, 6].map(sizeFor)).toEqual([5, 6, 7, 8, 9]);
  });

  it('이동은 제자리나 울타리·산이 없는 상하좌우 한 칸만 된다', () => {
    const b = plain(5, { mountains: [{ x: 2, y: 1 }], fences: [{ x: 1, y: 1, south: false }, { x: 3, y: 3, south: true }] });
    const from = { x: 1, y: 1 };
    expect(b.canMove(from, from)).toBe(true);
    expect(b.canMove(from, { x: 1, y: 2 })).toBe(true);
    expect(b.canMove(from, { x: 2, y: 1 })).toBe(false); // 산 (울타리도 있음)
    expect(b.canMove({ x: 3, y: 3 }, { x: 3, y: 4 })).toBe(false); // 남쪽 울타리
    expect(b.canMove({ x: 3, y: 4 }, { x: 3, y: 3 })).toBe(false); // 반대 방향도 막힘
    expect(b.canMove(from, { x: 2, y: 2 })).toBe(false); // 대각선
    expect(b.canMove(from, { x: 3, y: 1 })).toBe(false); // 두 칸
  });

  it('스킬 범위: 타격은 주변 8칸(가장자리는 잘림), 대각선은 끝까지, 강타는 고른 한 칸', () => {
    const b = plain(5);
    expect(b.area('strike', { x: 0, y: 0 }).length).toBe(3);
    expect(b.area('strike', { x: 2, y: 2 }).length).toBe(8);
    expect(b.area('diagonal', { x: 2, y: 2 }).length).toBe(8);
    expect(b.area('diagonal', { x: 0, y: 0 }).length).toBe(4);
    expect(b.area('smite', { x: 0, y: 0 }, { x: 4, y: 4 })).toEqual([{ x: 4, y: 4 }]);
    expect(b.area('smite', { x: 1, y: 1 }, { x: 1, y: 1 })).toEqual([]);
    expect(b.area('smite', { x: 1, y: 1 }, { x: 9, y: 9 })).toEqual([]);
  });

  it('스킬은 산과 울타리에 막히지 않는다', () => {
    const b = plain(5, { mountains: [{ x: 1, y: 1 }], fences: [{ x: 2, y: 2, south: false }] });
    expect(b.area('diagonal', { x: 0, y: 0 }).some((c) => c.x === 4 && c.y === 4)).toBe(true);
  });

  it('생성한 지도는 2~6명 모두 걸을 수 있는 칸이 이어져 있고 성소가 3개 이상이다', () => {
    for (let players = 2; players <= 6; players++) {
      for (let seed = 1; seed <= 25; seed++) {
        const data = generateBoard(players, seeded(seed * 7 + players));
        const board = new Board(data);
        expect(data.size).toBe(sizeFor(players));
        expect(board.connected()).toBe(true);
        expect(data.sanctums.length).toBeGreaterThanOrEqual(3);
        expect(data.sanctums.every((c) => board.walkable(c))).toBe(true);
      }
    }
  });
});
