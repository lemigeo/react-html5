import { afterEach, describe, expect, it } from 'vitest';
import { FakeGateway } from '../../net/fakeGateway';
import {
  Cell,
  CreateRoomReq,
  ErrorRes,
  JoinedRes,
  JoinRoomReq,
  ListRoomsRes,
  MsgId,
  RoomInfo,
  SanctumActNoti,
  SanctumActReq,
  SanctumEndNoti,
  SanctumMapNoti,
  SanctumRoomNoti,
  SanctumTurnNoti,
  TokenUpdateReq,
} from '../../net/proto';
import type { SanctumEvent, SanctumLink } from './protocol';
import { connectWsLink, errorText } from './wsLink';

const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));

let open: SanctumLink[] = [];
afterEach(() => {
  open.forEach((l) => l.close());
  open = [];
});

async function setup(options: { tokens?: string[] } = {}) {
  const server = new FakeGateway();
  const tokens = options.tokens ?? ['token-1'];
  let n = 0;
  const link = await connectWsLink({ url: 'ws://x/ws', token: async () => tokens[Math.min(n++, tokens.length - 1)], webSocket: server.factory, heartbeatMs: 30 });
  open.push(link);
  const events: SanctumEvent[] = [];
  link.subscribe((e) => events.push(e));
  const of = <T extends SanctumEvent['type']>(type: T) => events.filter((e): e is Extract<SanctumEvent, { type: T }> => e.type === type);
  return { server, link, events, of };
}

describe('connectWsLink', () => {
  it('로그인하고 WELCOME_RES 의 플레이어 ID 를 내 ID 로 쓴다', async () => {
    const { server, link } = await setup();
    expect(link.me).toBe('1042');
    expect(server.login?.token).toBe('token-1');
  });

  it('환영 메시지가 오지 않으면 실패한다', async () => {
    const server = new FakeGateway();
    server.welcome = null;
    // 환영 대기 시간(10초)을 기다리지 않도록 서버가 연결을 끊는다
    const result = connectWsLink({ url: 'ws://x/ws', token: async () => 't', webSocket: server.factory });
    await tick(50);
    server.close();
    await expect(result).rejects.toThrow('끊어졌습니다');
  });

  it('방 목록은 LIST_ROOMS_RES 로 답한다', async () => {
    const { server, link } = await setup();
    const promise = link.listRooms();
    await tick();
    expect(server.received.at(-1)?.id).toBe(MsgId.LIST_ROOMS_REQ);
    await server.pushMessage(MsgId.LIST_ROOMS_RES, ListRoomsRes, { rooms: [{ id: '7', name: '방', players: 1, maxPlayers: 4 }] });
    expect(await promise).toEqual([{ id: '7', name: '방', players: 1, maxPlayers: 4, remainingMs: 0 }]);
  });

  it('방 만들기 → 로비 대기방 → 인원 갱신 → 게임 시작 → 게임 서버 입장', async () => {
    const { server, link, of } = await setup();
    const created = link.createRoom('내 방', 4);
    await tick();
    expect(server.all(MsgId.CREATE_ROOM_REQ, CreateRoomReq)[0]).toMatchObject({ name: '내 방', maxPlayers: 4 });
    await server.pushMessage(MsgId.JOINED_RES, JoinedRes, { room: { id: '9', name: '내 방', players: 1, maxPlayers: 4 }, you: '1042' });
    await created;
    expect(of('lobbyRoom')[0]).toMatchObject({ owner: true, room: { id: '9', players: 1 } });

    await server.pushMessage(MsgId.ROOM_UPDATE_NOTI, RoomInfo, { id: '9', name: '내 방', players: 3, maxPlayers: 4 });
    await tick();
    expect(of('lobbyRoom').at(-1)).toMatchObject({ owner: true, room: { players: 3 } });

    await link.startGame();
    await tick();
    expect(server.received.at(-1)?.id).toBe(MsgId.START_GAME_REQ);

    // 서버가 MOVE_TO_ROOM_NOTI 를 보내면 클라이언트가 ENTER_GAME_REQ 로 답한다
    await server.pushMessage(MsgId.MOVE_TO_ROOM_NOTI, RoomInfo, { id: '9', name: '내 방', players: 3, maxPlayers: 4 });
    await tick(50);
    expect(server.received.some((p) => p.id === MsgId.ENTER_GAME_REQ)).toBe(true);
  });

  it('남의 방에 들어가면 방장이 아니다', async () => {
    const { server, link, of } = await setup();
    const joined = link.joinRoom('7');
    await tick();
    expect(server.all(MsgId.JOIN_ROOM_REQ, JoinRoomReq)[0].roomId).toBe('7');
    await server.pushMessage(MsgId.JOINED_RES, JoinedRes, { room: { id: '7', name: 'a', players: 2, maxPlayers: 4 } });
    await joined;
    expect(of('lobbyRoom')[0].owner).toBe(false);
  });

  it('요청이 거절되면 그 요청이 실패하고, 쿼터 오류는 남은 시간을 알려 준다', async () => {
    const { server, link } = await setup();
    const full = link.joinRoom('7');
    await tick();
    await server.pushMessage(MsgId.ERROR_RES, ErrorRes, { code: 13, message: 'full', requestId: MsgId.JOIN_ROOM_REQ });
    await expect(full).rejects.toThrow('방이 가득');

    const quota = link.createRoom('x', 2);
    await tick();
    await server.pushMessage(MsgId.ERROR_RES, ErrorRes, { code: 21, message: 'q', requestId: MsgId.CREATE_ROOM_REQ, retryAfterSeconds: 5400 });
    await expect(quota).rejects.toThrow('약 2시간 뒤');
  });

  it('응답을 기다리는 요청이 없는 오류는 error 이벤트다', async () => {
    const { server, of } = await setup();
    await server.pushMessage(MsgId.ERROR_RES, ErrorRes, { code: 16, message: 'not owner', requestId: MsgId.START_GAME_REQ });
    await tick();
    expect(of('error')[0].message).toBe('방장만 할 수 있습니다.');
  });

  it('게임 알림을 화면 이벤트로 바꾼다', async () => {
    const { server, of } = await setup();
    await server.pushMessage(MsgId.SANCTUM_ROOM_NOTI, SanctumRoomNoti, {
      phase: 1, remainingMs: 30000, owner: '1042', minPlayers: 2, maxPlayers: 6,
      characters: [
        { playerId: '1042', nickname: 'player1042', health: 100, maxHealth: 100, alive: true, luck: 120 },
        { playerId: '1043', nickname: 'player1043', health: 100, maxHealth: 100, alive: true, luck: 0 },
      ],
    });
    await server.pushMessage(MsgId.SANCTUM_MAP_NOTI, SanctumMapNoti, {
      size: 5, mountains: [{ x: 1, y: 1 }], fences: [{ x: 0, y: 0, south: true }], sanctums: [{ x: 4, y: 4 }], mapId: 3, remainingMs: 20000,
    });
    await server.pushMessage(MsgId.SANCTUM_PLACED_RES, Cell, { x: 2, y: 0 });
    await server.pushMessage(MsgId.SANCTUM_TURN_NOTI, SanctumTurnNoti, {
      turn: 1, playerId: '1042', remainingMs: 10000, skills: [{ skill: 1, cooldown: 0 }, { skill: 2, cooldown: 3 }, { skill: 3, cooldown: 5 }],
    });
    await server.pushMessage(MsgId.SANCTUM_ACT_NOTI, SanctumActNoti, {
      turn: 1, playerId: '1042', skill: 1, hits: [{ playerId: '1043', damage: 15, critical: true, multiplier: 1.5, health: 85 }],
      litSanctums: [{ x: 4, y: 4 }], position: { x: 2, y: 1 },
    });
    await server.pushMessage(MsgId.SANCTUM_END_NOTI, SanctumEndNoti, {
      reason: 1, results: [{ playerId: '1042', nickname: 'player1042', health: 100, alive: true, winner: true, reward: 100, money: 300 }],
    });
    await server.push(MsgId.MOVE_TO_LOBBY_NOTI);
    await tick(60);

    const room = of('room')[0].noti;
    expect(room.phase).toBe('waiting');
    expect(room.characters[0].luck).toBe(120); // 내 운만 보인다
    expect(room.characters[1].luck).toBeUndefined();
    expect(of('map')[0].noti).toMatchObject({ size: 5, mountains: [{ x: 1, y: 1 }], fences: [{ x: 0, y: 0, south: true }], sanctums: [{ x: 4, y: 4 }], mapId: 3 });
    expect(of('placed')[0].cell).toEqual({ x: 2, y: 0 });
    expect(of('turn')[0].noti.skills).toEqual([{ skill: 'strike', cooldown: 0 }, { skill: 'diagonal', cooldown: 3 }, { skill: 'smite', cooldown: 5 }]);
    expect(of('act')[0].noti).toMatchObject({ skill: 'strike', position: { x: 2, y: 1 }, hits: [{ playerId: '1043', damage: 15, critical: true, multiplier: 1.5, health: 85, dead: false }] });
    expect(of('end')[0].noti).toMatchObject({ reason: 'last_standing', results: [{ winner: true, money: 300 }] });
    expect(of('lobby')).toHaveLength(1);
  });

  it('요청 인코딩: 배치, 행동(강타만 대상 포함), 시작, 나가기', async () => {
    const { server, link } = await setup();
    await link.place({ x: 0, y: 0 });
    await link.act({ move: { x: 1, y: 0 }, skill: 'strike', target: { x: 3, y: 3 } });
    await link.act({ move: { x: 0, y: 0 }, skill: 'smite', target: { x: 4, y: 2 } });
    await link.start();
    await link.leave();
    await tick();
    const ids = server.received.map((p) => p.id);
    expect(ids).toEqual([MsgId.SANCTUM_PLACE_REQ, MsgId.SANCTUM_ACT_REQ, MsgId.SANCTUM_ACT_REQ, MsgId.SANCTUM_START_REQ, MsgId.LEAVE_ROOM_REQ]);
    expect(server.received[0].payload.length).toBe(0); // 0,0 칸은 빈 메시지
    const [strike, smite] = server.all(MsgId.SANCTUM_ACT_REQ, SanctumActReq);
    expect(strike).toMatchObject({ skill: 1, move: { x: 1, y: 0 }, target: undefined });
    expect(smite).toMatchObject({ skill: 3, move: { x: 0, y: 0 }, target: { x: 4, y: 2 } });
  });

  it('내가 쓰러진 뒤의 나가기는 SANCTUM_LEAVE_REQ 다', async () => {
    const { server, link } = await setup();
    await server.pushMessage(MsgId.SANCTUM_ACT_NOTI, SanctumActNoti, {
      turn: 2, playerId: '1043', skill: 3, hits: [{ playerId: '1042', damage: 30, health: 0, dead: true }], litSanctums: [],
    });
    await tick();
    await link.leave();
    await tick();
    expect(server.received.at(-1)?.id).toBe(MsgId.SANCTUM_LEAVE_REQ);
  });

  it('IAM 토큰이 갱신되었으면 방을 만들기 전에 게이트웨이에 새 토큰을 알린다', async () => {
    // 첫 호출은 로그인용, 두 번째부터는 갱신된 토큰
    const { server, link } = await setup({ tokens: ['token-1', 'token-2'] });
    void link.createRoom('x', 2).catch(() => {});
    await tick(40);
    const ids = server.received.map((p) => p.id);
    expect(ids.slice(0, 2)).toEqual([MsgId.TOKEN_UPDATE_REQ, MsgId.CREATE_ROOM_REQ]);
    expect(server.all(MsgId.TOKEN_UPDATE_REQ, TokenUpdateReq)[0].token).toBe('token-2');
  });

  it('하트비트를 보낸다', async () => {
    const { server } = await setup();
    await tick(100);
    expect(server.heartbeats.length).toBeGreaterThanOrEqual(2);
  });

  it('연결이 끊어지면 closed 이벤트와 함께 기다리던 요청이 실패한다', async () => {
    const { server, link, of } = await setup();
    const rooms = link.listRooms();
    await tick();
    server.close();
    await expect(rooms).rejects.toThrow('끊어졌습니다');
    expect(of('closed')).toHaveLength(1);
  });
});

describe('errorText', () => {
  it('쿼터 대기 시간을 읽기 좋게 바꾼다', () => {
    expect(errorText({ code: 21, message: '', retryAfterSeconds: 45 })).toContain('45초');
    expect(errorText({ code: 21, message: '', retryAfterSeconds: 600 })).toContain('10분');
    expect(errorText({ code: 21, message: '', retryAfterSeconds: 0 })).toBe('사용 시간이 모두 소진되었습니다.');
    expect(errorText({ code: 20, message: 'no_seat', retryAfterSeconds: 0 })).toContain('no_seat');
    expect(errorText({ code: 999, message: '서버 메시지', retryAfterSeconds: 0 })).toBe('서버 메시지');
  });
});
