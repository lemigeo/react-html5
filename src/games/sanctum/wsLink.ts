import { connectGateway, type Gateway, type WebSocketFactory } from '../../net/gateway';
import { decode } from '../../net/protobuf';
import {
  Cell as CellSchema,
  CreateRoomReq,
  END_REASONS,
  ErrorCode,
  ErrorRes,
  HeartbeatReq,
  JoinedRes,
  JoinRoomReq,
  ListRoomsRes,
  MsgId,
  PHASES,
  RoomInfo as RoomInfoSchema,
  SanctumActNoti,
  SanctumActReq,
  SanctumCharacter,
  SanctumEndNoti,
  SanctumMapNoti,
  SanctumRoomNoti,
  SanctumTurnNoti,
  SKILL_NUMBER,
  SKILLS_BY_NUMBER,
  TokenUpdateReq,
  WelcomeRes,
} from '../../net/proto';
import type { ActNoti, Cell, EndNoti, MapNoti, RoomInfo, RoomNoti, SanctumEvent, SanctumLink, TurnNoti } from './protocol';

export interface WsLinkOptions {
  /** 게이트웨이 WebSocket 주소 (예: ws://localhost:7001/ws, 같은 출처이면 /ws) */
  url: string;
  /** 지금 쓸 수 있는 IAM access token. 만료가 가까우면 갱신해서 돌려준다. */
  token: () => Promise<string>;
  /** 여러 조직에 속한 계정이 서비스를 쓸 조직 */
  orgId?: string;
  heartbeatMs?: number;
  webSocket?: WebSocketFactory;
}

/** 서버 오류 코드를 사용자에게 보여 줄 말로 바꾼다. 코드로 설명이 충분하지 않으면 서버가 준 문장을 쓴다. */
export function errorText(error: { code: number; message: string; retryAfterSeconds: number }): string {
  switch (error.code) {
    case ErrorCode.QUOTA_EXCEEDED: {
      const s = error.retryAfterSeconds;
      const wait = s >= 3600 ? `${Math.ceil(s / 3600)}시간` : s >= 60 ? `${Math.ceil(s / 60)}분` : `${s}초`;
      return s > 0 ? `사용 시간이 모두 소진되었습니다. 약 ${wait} 뒤에 다시 할 수 있습니다.` : '사용 시간이 모두 소진되었습니다.';
    }
    case ErrorCode.SERVICE_DENIED:
      return `이 서비스를 쓸 수 없습니다. ${error.message}`.trim();
    case ErrorCode.UNAUTHORIZED:
      return '로그인이 만료되었습니다. 다시 시도해 주세요.';
    case ErrorCode.RATE_LIMITED:
      return '요청이 너무 빠릅니다. 잠시 뒤에 다시 시도해 주세요.';
    case ErrorCode.ROOM_NOT_FOUND:
      return '방을 찾을 수 없습니다.';
    case ErrorCode.ROOM_FULL:
      return '방이 가득 찼습니다.';
    case ErrorCode.ALREADY_IN_ROOM:
      return '이미 방에 들어가 있습니다.';
    case ErrorCode.NOT_ROOM_OWNER:
      return '방장만 할 수 있습니다.';
    case ErrorCode.GAME_STARTED:
      return '이미 게임이 시작된 방입니다.';
    case ErrorCode.NO_GAME_SERVER:
      return '지금 사용할 수 있는 게임 서버가 없습니다.';
    case ErrorCode.SERVER_UNAVAILABLE:
    case ErrorCode.SERVER_FULL:
      return '서버가 바쁩니다. 잠시 뒤에 다시 시도해 주세요.';
    case ErrorCode.DUPLICATE_LOGIN:
      return '다른 곳에서 로그인했습니다.';
    default:
      return error.message || '요청을 처리하지 못했습니다.';
  }
}

const cell = (c?: { x: number; y: number }): Cell | undefined => (c ? { x: c.x, y: c.y } : undefined);
const cells = (list: { x: number; y: number }[]): Cell[] => list.map((c) => ({ x: c.x, y: c.y }));

interface Pending {
  /** 이 요청이 실패하면 ERROR_RES.request_id 로 오는 메시지 ID */
  requestId: number;
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  /** 이 메시지가 오면 성공으로 끝낸다 */
  until: number;
}

/**
 * go-socket 게이트웨이에 붙는 SanctumLink. 로그인(IAM access token) 뒤 환영 메시지를 받으면 만들어진다.
 * 서버가 요청에 응답하는 방식은 세 가지다: 응답 메시지(LIST_ROOMS_RES, JOINED_RES)가 오는 요청은 그것으로 끝내고,
 * 응답이 없는 요청(시작·배치·행동·나가기)은 보낸 즉시 끝낸다. 거절(ERROR_RES)은 기다리는 요청이 있으면 그 요청의 오류로,
 * 없으면 'error' 이벤트로 알린다.
 */
export async function connectWsLink(options: WsLinkOptions): Promise<SanctumLink> {
  const firstToken = await options.token();
  const gateway: Gateway = await connectGateway({ url: options.url, token: firstToken, orgId: options.orgId, webSocket: options.webSocket });
  let lastToken = firstToken;
  const listeners = new Set<(event: SanctumEvent) => void>();
  const pending: Pending[] = [];
  const emit = (event: SanctumEvent) => listeners.forEach((l) => l(event));
  let owner = false;
  let dead = false;
  let me = '';
  let heartbeat: ReturnType<typeof setInterval> | undefined;

  // 로그인이 끝나면 로비 서버가 WELCOME_RES{player_id} 를 보낸다. 서버가 쓰는 내 플레이어 ID 는 여기서 알 수 있다.
  let gotWelcome: (id: string) => void = () => {};
  let welcomeFailed: (error: Error) => void = () => {};
  const welcome = new Promise<string>((resolve, reject) => {
    gotWelcome = resolve;
    welcomeFailed = reject;
  });

  const settle = (id: number, value: unknown) => {
    const i = pending.findIndex((p) => p.until === id);
    if (i >= 0) pending.splice(i, 1)[0].resolve(value);
  };

  const onMessage = (id: number, payload: Uint8Array) => {
    switch (id) {
      case MsgId.WELCOME_RES:
        gotWelcome(decode<{ playerId: string }>(WelcomeRes, payload).playerId);
        break;
      case MsgId.LIST_ROOMS_RES:
        settle(id, decode<{ rooms: RoomInfo[] }>(ListRoomsRes, payload).rooms);
        break;
      case MsgId.JOINED_RES: {
        const joined = decode<{ room?: RoomInfo }>(JoinedRes, payload);
        if (joined.room) emit({ type: 'lobbyRoom', room: joined.room, owner });
        settle(id, undefined);
        break;
      }
      case MsgId.ROOM_UPDATE_NOTI:
        emit({ type: 'lobbyRoom', room: decode<RoomInfo>(RoomInfoSchema, payload), owner });
        break;
      case MsgId.MOVE_TO_ROOM_NOTI:
        // 방장이 게임을 시작했다. 게임 서버로 옮겨 가려면 ENTER_GAME_REQ 로 답한다.
        void ensureToken()
          .then(() => gateway.send(MsgId.ENTER_GAME_REQ))
          .catch((e: Error) => emit({ type: 'error', message: e.message }));
        break;
      case MsgId.LEFT_RES:
        settle(id, undefined);
        emit({ type: 'lobby' });
        break;
      case MsgId.ROOM_CLOSED_NOTI:
      case MsgId.MOVE_TO_LOBBY_NOTI:
        emit({ type: 'lobby' });
        break;
      case MsgId.SANCTUM_ROOM_NOTI: {
        const n = decode<{ phase: number; remainingMs: number; owner: string; minPlayers: number; maxPlayers: number; characters: RoomNoti['characters'] }>(SanctumRoomNoti, payload);
        emit({
          type: 'room',
          noti: {
            phase: PHASES[n.phase] ?? 'waiting',
            remainingMs: n.remainingMs,
            owner: n.owner,
            minPlayers: n.minPlayers,
            maxPlayers: n.maxPlayers,
            // luck 는 본인에게만 오고 다른 캐릭터는 0 이다
            characters: n.characters.map((c) => ({ ...c, luck: c.playerId === me ? c.luck : undefined })),
          },
        });
        break;
      }
      case MsgId.SANCTUM_MAP_NOTI: {
        const n = decode<{ size: number; mountains: Cell[]; fences: { x: number; y: number; south: boolean }[]; sanctums: Cell[]; mapId: number; remainingMs: number }>(SanctumMapNoti, payload);
        const noti: MapNoti = { ...n, mountains: cells(n.mountains), sanctums: cells(n.sanctums) };
        emit({ type: 'map', noti });
        break;
      }
      case MsgId.SANCTUM_PLACED_RES:
        emit({ type: 'placed', cell: cell(decode<Cell>(CellSchema, payload))! });
        break;
      case MsgId.SANCTUM_TURN_NOTI: {
        const n = decode<{ turn: number; playerId: string; remainingMs: number; skills: { skill: number; cooldown: number }[] }>(SanctumTurnNoti, payload);
        const noti: TurnNoti = {
          turn: n.turn,
          playerId: n.playerId,
          remainingMs: n.remainingMs,
          skills: n.skills.flatMap((s) => (SKILLS_BY_NUMBER[s.skill] ? [{ skill: SKILLS_BY_NUMBER[s.skill]!, cooldown: s.cooldown }] : [])),
        };
        emit({ type: 'turn', noti });
        break;
      }
      case MsgId.SANCTUM_ACT_NOTI: {
        const n = decode<{ turn: number; playerId: string; skill: number; skipped: boolean; hits: ActNoti['hits']; litSanctums: Cell[]; position?: Cell }>(SanctumActNoti, payload);
        for (const h of n.hits) if (h.playerId === me && h.dead) dead = true;
        emit({
          type: 'act',
          noti: {
            turn: n.turn,
            playerId: n.playerId,
            skill: SKILLS_BY_NUMBER[n.skill],
            skipped: n.skipped,
            // 서버는 float32 로 보내므로 1.5, 2 같은 값은 정확하다
            hits: n.hits,
            litSanctums: cells(n.litSanctums),
            position: cell(n.position),
          },
        });
        break;
      }
      case MsgId.SANCTUM_END_NOTI: {
        const n = decode<{ reason: number; results: EndNoti['results'] }>(SanctumEndNoti, payload);
        emit({ type: 'end', noti: { reason: END_REASONS[n.reason] ?? 'abandoned', results: n.results } });
        break;
      }
      case MsgId.ERROR_RES: {
        const error = decode<{ code: number; message: string; requestId: number; retryAfterSeconds: number }>(ErrorRes, payload);
        const message = errorText(error);
        const i = pending.findIndex((p) => p.requestId === error.requestId);
        if (i >= 0) pending.splice(i, 1)[0].reject(new Error(message));
        else emit({ type: 'error', message });
        break;
      }
      default:
        break; // HEARTBEAT_RES, USER_INFO_RES, ENTER_GAME_RES 등 화면이 쓰지 않는 응답
    }
  };

  /** 갱신된 IAM 토큰이 있으면 게이트웨이에 알린다(서버가 IAM에 사용 자격·쿼터를 물을 때 본인 토큰을 쓴다). */
  async function ensureToken() {
    const token = await options.token();
    if (token !== lastToken) {
      if (lastToken) await gateway.sendMessage(MsgId.TOKEN_UPDATE_REQ, TokenUpdateReq, { token });
      lastToken = token;
    }
  }
  const request = <T>(requestId: number, until: number, send: () => Promise<void>): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const entry: Pending = { requestId, until, resolve: resolve as (v: unknown) => void, reject };
      pending.push(entry);
      send().catch((e: Error) => {
        const i = pending.indexOf(entry);
        if (i >= 0) pending.splice(i, 1);
        reject(e);
      });
    });

  const fire = (id: number, body?: () => Promise<void>) => (body ? body() : gateway.send(id));

  gateway.onMessage(onMessage);
  const welcomeTimer = setTimeout(() => welcomeFailed(new Error('서버가 환영 메시지를 보내지 않았습니다.')), 10_000);
  gateway.onClose((reason) => {
    welcomeFailed(new Error(reason));
    clearInterval(heartbeat);
    for (const p of pending.splice(0)) p.reject(new Error(reason));
    emit({ type: 'closed', reason });
  });
  // 서버는 60초 동안 아무것도 오지 않으면 연결을 끊는다.
  heartbeat = setInterval(() => void gateway.sendMessage(MsgId.HEARTBEAT_REQ, HeartbeatReq, { clientTimeMs: Date.now() }).catch(() => {}), options.heartbeatMs ?? 15_000);

  try {
    me = await welcome;
  } catch (error) {
    gateway.close();
    throw error;
  } finally {
    clearTimeout(welcomeTimer);
  }

  return {
    me,
    listRooms: () => request<RoomInfo[]>(MsgId.LIST_ROOMS_REQ, MsgId.LIST_ROOMS_RES, () => gateway.send(MsgId.LIST_ROOMS_REQ)),
    async createRoom(name, maxPlayers) {
      await ensureToken();
      owner = true;
      dead = false;
      await request<void>(MsgId.CREATE_ROOM_REQ, MsgId.JOINED_RES, () => gateway.sendMessage(MsgId.CREATE_ROOM_REQ, CreateRoomReq, { name, maxPlayers })).catch((e) => {
        owner = false;
        throw e;
      });
    },
    async joinRoom(id) {
      await ensureToken();
      owner = false;
      dead = false;
      await request<void>(MsgId.JOIN_ROOM_REQ, MsgId.JOINED_RES, () => gateway.sendMessage(MsgId.JOIN_ROOM_REQ, JoinRoomReq, { roomId: id }));
    },
    leave: () => fire(dead ? MsgId.SANCTUM_LEAVE_REQ : MsgId.LEAVE_ROOM_REQ),
    async startGame() {
      await ensureToken();
      await gateway.send(MsgId.START_GAME_REQ);
    },
    start: () => fire(MsgId.SANCTUM_START_REQ),
    setLook: (look) => gateway.sendMessage(MsgId.SANCTUM_LOOK_REQ, SanctumCharacter, { ...look }),
    place: (c) => gateway.sendMessage(MsgId.SANCTUM_PLACE_REQ, CellSchema, { ...c }),
    act: (req) =>
      gateway.sendMessage(MsgId.SANCTUM_ACT_REQ, SanctumActReq, {
        move: req.move,
        skill: SKILL_NUMBER[req.skill],
        // 강타가 아니면 대상은 서버가 무시한다. 보내지 않는다.
        ...(req.skill === 'smite' && req.target ? { target: req.target } : {}),
      }),
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    close() {
      clearInterval(heartbeat);
      listeners.clear();
      gateway.close();
    },
  };
}
