import { describe, expect, it } from 'vitest';
import { move } from './movement';

describe('move', () => {
  const bounds = { x: 100, y: 100 };

  it('눌린 방향으로 시간에 비례해 이동한다', () => {
    expect(move({ x: 0, y: 0 }, new Set(['ArrowRight']), 0.1, bounds)).toEqual({ x: 20, y: 0 });
  });

  it('영역 밖으로 나가지 않는다', () => {
    expect(move({ x: 0, y: 100 }, new Set(['ArrowLeft', 'ArrowDown']), 1, bounds)).toEqual({ x: 0, y: 100 });
  });
});
