import { describe, expect, it } from 'vitest';
import type { Character, RoomNoti } from './protocol';
import { initialState, reduce, stepOf } from './state';

const chars: Character[] = [
  { playerId: '1', nickname: 'player1', health: 100, maxHealth: 100, alive: true, luck: 120 },
  { playerId: '2', nickname: 'player2', health: 100, maxHealth: 100, alive: true },
];
const room = (phase: RoomNoti['phase'], remainingMs = 5000): RoomNoti => ({ phase, remainingMs, owner: '1', minPlayers: 2, maxPlayers: 4, characters: chars });

describe('sanctum state', () => {
  it('단계가 알림에 따라 로비 → 대기 → 배치 → 진행 → 결과 → 로비로 바뀐다', () => {
    let s = initialState('1');
    expect(stepOf(s)).toBe('lobby');
    s = reduce(s, { type: 'room', noti: room('waiting', 30000) }, 1000);
    expect(stepOf(s)).toBe('waiting');
    expect(s.roomDeadline).toBe(31000);
    s = reduce(s, { type: 'room', noti: room('placing', 20000) }, 2000);
    s = reduce(s, { type: 'map', noti: { size: 5, mountains: [], fences: [], sanctums: [], mapId: 1, remainingMs: 20000 } }, 2000);
    expect(stepOf(s)).toBe('placing');
    expect(s.mapDeadline).toBe(22000);
    s = reduce(s, { type: 'placed', cell: { x: 1, y: 2 } }, 2500);
    expect(s.position).toEqual({ x: 1, y: 2 });
    s = reduce(s, { type: 'room', noti: room('playing', 180000) }, 3000);
    expect(stepOf(s)).toBe('playing');
    s = reduce(s, { type: 'end', noti: { reason: 'time_up', results: [] } }, 4000);
    s = reduce(s, { type: 'lobby' }, 4000);
    expect(stepOf(s)).toBe('ended'); // 결과 화면은 닫을 때까지 유지
    s = reduce(s, { type: 'reset' }, 4000);
    expect(stepOf(s)).toBe('lobby');
  });

  it('결과 없이 로비로 오면 바로 로비다', () => {
    let s = reduce(initialState('1'), { type: 'room', noti: room('waiting') }, 0);
    s = reduce(s, { type: 'lobby' }, 0);
    expect(stepOf(s)).toBe('lobby');
    expect(s.room).toBeUndefined();
  });

  it('행동 알림은 체력, 켜진 성소, 기록에 반영하고 위치는 내 행동에서만 바꾼다', () => {
    let s = reduce(initialState('1'), { type: 'room', noti: room('playing') }, 0);
    s = reduce(s, { type: 'placed', cell: { x: 0, y: 0 } }, 0);
    s = reduce(s, {
      type: 'act',
      noti: { turn: 2, playerId: '2', skill: 'strike', skipped: false, litSanctums: [{ x: 3, y: 3 }], position: { x: 4, y: 4 },
        hits: [{ playerId: '1', damage: 15, critical: true, multiplier: 1.5, health: 85, dead: false }] },
    }, 0);
    expect(s.position).toEqual({ x: 0, y: 0 }); // 남의 위치는 쓰지 않는다
    expect(s.room?.characters[0].health).toBe(85);
    expect(s.lit).toEqual([{ x: 3, y: 3 }]);
    s = reduce(s, {
      type: 'act',
      noti: { turn: 3, playerId: '1', skill: 'smite', skipped: false, litSanctums: [], position: { x: 0, y: 1 },
        hits: [{ playerId: '2', damage: 30, critical: false, multiplier: 1, health: 0, dead: true }] },
    }, 0);
    expect(s.position).toEqual({ x: 0, y: 1 });
    expect(s.room?.characters[1].alive).toBe(false);
    expect(s.log).toHaveLength(2);
  });
});
