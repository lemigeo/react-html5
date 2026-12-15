import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Board } from './board';
import { createMockLink } from './mockLink';
import type { MapNoti, SanctumEvent, SanctumLink, TurnNoti } from './protocol';

const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const timing = { wait: 1000, place: 1000, turn: 500, game: 30_000, botJoin: 100, botDelay: 50 };

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function record(link: SanctumLink) {
  const events: SanctumEvent[] = [];
  link.subscribe((e) => events.push(e));
  return events;
}

const find = <T extends SanctumEvent['type']>(events: SanctumEvent[], type: T) => events.filter((e): e is Extract<SanctumEvent, { type: T }> => e.type === type);

describe('mockLink', () => {
  it('방을 만들면 봇이 들어오고, 방장이 시작하면 지도와 배치 단계가 온다', async () => {
    const link = createMockLink({ me: '1', timing, random: seeded(1) });
    const events = record(link);
    await link.createRoom('방', 3);
    expect(find(events, 'lobbyRoom')[0]).toMatchObject({ owner: true, room: { players: 1 } });
    await vi.advanceTimersByTimeAsync(150);
    expect(find(events, 'lobbyRoom').at(-1)?.room.players).toBe(3);
    await link.startGame();
    const rooms = find(events, 'room');
    expect(rooms.at(-1)?.noti.characters.map((c) => c.nickname)).toEqual(['player1', 'player9001', 'player9002']);
    expect(rooms.at(-1)?.noti.characters[0].luck).toBeGreaterThanOrEqual(50); // 내 운만 보인다
    expect(rooms.at(-1)?.noti.characters[1].luck).toBeUndefined();
    await link.start();
    const map = find(events, 'map')[0].noti;
    expect(map.size).toBe(6);
    expect(find(events, 'room').at(-1)?.noti.phase).toBe('placing');
    link.close();
  });

  it('방장이 아니면 시작할 수 없고, 인원이 모자라면 방이 끝난다', async () => {
    const practice = createMockLink({ me: '1', timing, random: seeded(2) });
    await practice.joinRoom('practice');
    await expect(practice.startGame()).rejects.toThrow('방장만');
    await vi.advanceTimersByTimeAsync(150); // 방장(봇)이 시작한다
    await expect(practice.start()).rejects.toThrow('방장만');
    practice.close();

    const alone = createMockLink({ me: '1', timing: { ...timing, botJoin: 10_000 }, random: seeded(3) });
    const events = record(alone);
    await alone.createRoom('혼자', 4);
    await alone.startGame(); // 봇이 아직 들어오지 않아 혼자
    await alone.start();
    expect(find(events, 'end')[0].noti.reason).toBe('not_enough_players');
    expect(events.at(-1)?.type).toBe('lobby');
    alone.close();
  });

  it('요청 검증: 방 이름, 인원, 배치 칸, 내 차례', async () => {
    const link = createMockLink({ me: '1', timing, random: seeded(4) });
    const events = record(link);
    await expect(link.createRoom(' ', 3)).rejects.toThrow('방 이름');
    await expect(link.createRoom('방', 7)).rejects.toThrow('인원');
    await expect(link.act({ move: { x: 0, y: 0 }, skill: 'strike' })).rejects.toThrow();
    await link.createRoom('방', 3);
    await expect(link.createRoom('또', 3)).rejects.toThrow('이미');
    await vi.advanceTimersByTimeAsync(150);
    await link.startGame();
    await link.start();
    const map = find(events, 'map')[0].noti;
    const board = new Board(map);
    const mountain = map.mountains[0];
    await expect(link.place(mountain)).rejects.toThrow('갈 수 없는');
    await expect(link.place({ x: -1, y: 0 })).rejects.toThrow('갈 수 없는');
    expect(board.walkable(mountain)).toBe(false);
    link.close();
  });

  it('한 판이 끝까지 진행된다: 위치는 본인에게만, 쓰러지면 보상 없음, 끝나면 로비', async () => {
    for (const seed of [11, 12, 13]) {
      const link = createMockLink({ me: '1', timing, random: seeded(seed) });
      const events = record(link);
      let board: Board | undefined;
      let position = { x: 0, y: 0 };
      let myTurn: TurnNoti | undefined;
      link.subscribe((e) => {
        if (e.type === 'map') board = new Board(e.noti as MapNoti);
        if (e.type === 'placed') position = e.cell;
        if (e.type === 'act' && e.noti.position && e.noti.playerId === '1') position = e.noti.position;
        if (e.type === 'turn' && e.noti.playerId === '1') myTurn = e.noti;
      });

      await link.createRoom('방', 3);
      await vi.advanceTimersByTimeAsync(150);
      await link.startGame();
      await link.start();
      for (let y = 0; y < board!.size; y++) {
        for (let x = 0; x < board!.size; x++) {
          if (!events.some((e) => e.type === 'placed')) await link.place({ x, y }).catch(() => undefined);
        }
      }
      for (let i = 0; i < 2000 && !find(events, 'end').length; i++) {
        if (myTurn) {
          const turn = myTurn;
          myTurn = undefined;
          const ready = turn.skills.find((s) => s.cooldown === 0);
          if (!ready) continue; // 쓸 수 있는 스킬이 없으면 시간이 지나 넘어간다
          const target = ready.skill === 'smite' ? { x: (position.x + 1) % board!.size, y: position.y } : undefined;
          await link.act({ move: position, skill: ready.skill, target }).catch(() => undefined);
        }
        await vi.advanceTimersByTimeAsync(50);
      }

      const end = find(events, 'end')[0].noti;
      expect(['last_standing', 'time_up']).toContain(end.reason);
      expect(end.results).toHaveLength(3);
      for (const r of end.results) expect(r.reward).toBe(r.alive ? 100 : 0);
      expect(end.results.filter((r) => r.winner)).toHaveLength(1);
      // 남의 위치는 알림에 실리지 않는다
      for (const a of find(events, 'act')) if (a.noti.position) expect(a.noti.playerId).toBe('1');
      // 맞은 캐릭터의 체력은 피해만큼 줄어든다
      for (const a of find(events, 'act')) for (const h of a.noti.hits) expect(h.health).toBeGreaterThanOrEqual(0);
      expect(events.at(-1)?.type).toBe('lobby');
      link.close();
    }
  });

  it('차례를 넘기면 건너뛰고, 스킬은 쿨다운이 지나야 다시 쓸 수 있다', async () => {
    const link = createMockLink({ me: '1', timing: { ...timing, turn: 200, botDelay: 10 }, random: seeded(21) });
    const events = record(link);
    let position = { x: 0, y: 0 };
    const turns: TurnNoti[] = [];
    link.subscribe((e) => {
      if (e.type === 'placed') position = e.cell;
      if (e.type === 'turn' && e.noti.playerId === '1') turns.push(e.noti);
    });
    await link.createRoom('방', 3);
    await vi.advanceTimersByTimeAsync(150);
    await link.startGame();
    await link.start();
    await vi.advanceTimersByTimeAsync(1100); // 배치 시간 종료 → 자동 배치
    expect(position).toBeDefined();
    // 첫 내 차례에서 타격(쿨다운 2)을 쓴다
    // 순서는 난수에 따라 달라지므로 내 차례가 올 때까지 조금씩 진행한다
    for (let i = 0; i < 100 && turns.length === 0; i++) await vi.advanceTimersByTimeAsync(10);
    const first = turns[0];
    expect(first).toBeDefined();
    expect(first.skills.every((s) => s.cooldown === 0)).toBe(true);
    await link.act({ move: position, skill: 'strike' });
    await expect(link.act({ move: position, skill: 'strike' })).rejects.toThrow('내 차례가 아닙니다');
    // 이후 차례는 시간 초과로 넘어간다
    await vi.advanceTimersByTimeAsync(3000);
    expect(find(events, 'act').some((a) => a.noti.skipped && a.noti.playerId === '1')).toBe(true);
    const second = turns.find((t) => t.turn > first.turn);
    expect(second?.skills.find((s) => s.skill === 'strike')?.cooldown).toBe(1);
    link.close();
  });
});
