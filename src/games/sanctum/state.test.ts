import { describe, expect, it } from 'vitest';
import type { Character, RoomNoti } from './protocol';
import { clock, initialState, reduce, startsInText, stepOf, waitingText } from './state';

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

describe('대기방 안내', () => {
  it('정원이 차야 시작할 수 있다고 안내한다', () => {
    expect(waitingText(true, 1, 4)).toBe('3명이 더 들어오면 게임을 시작할 수 있습니다.');
    expect(waitingText(true, 4, 4)).toContain('모두 모였습니다');
    expect(waitingText(false, 2, 4)).toContain('2명이 더 모이기를');
  });
});

describe('대기방 카운트다운', () => {
  it('받은 시각에 남은 시간을 더해 마감 시각을 정한다', () => {
    const s0 = initialState('1');
    const s1 = reduce(s0, { type: 'lobbyRoom', room: { id: '1', name: 'a', players: 1, maxPlayers: 4, remainingMs: 60_000 }, owner: true }, 1_000);
    expect(s1.lobbyDeadline).toBe(61_000);
    const s2 = reduce(s1, { type: 'lobbyRoom', room: { id: '1', name: 'a', players: 2, maxPlayers: 4 }, owner: true }, 5_000);
    expect(s2.lobbyDeadline).toBe(0); // 시간 제한이 없는 방
  });

  it('m:ss 로 보이고 끝나면 봇이 채운다고 알린다', () => {
    expect(clock(60)).toBe('1:00');
    expect(clock(9)).toBe('0:09');
    expect(startsInText(60)).toContain('1:00 후에 게임이 시작됩니다');
    expect(startsInText(0)).toContain('봇');
  });
});

describe('턴 시간 제한', () => {
  const turn = (remainingMs: number) => ({ type: 'turn' as const, noti: { turn: 1, playerId: '1', remainingMs, skills: [] } });
  it('제한이 있으면 알림을 받은 시각 + remainingMs 가 마감이다', () => {
    expect(reduce(initialState('1'), turn(10_000), 1_000).turnDeadline).toBe(11_000);
  });
  it('remainingMs 가 0 이면 시간 제한 없음(마감 0)이다', () => {
    expect(reduce(initialState('1'), turn(0), 1_000).turnDeadline).toBe(0);
  });
});
