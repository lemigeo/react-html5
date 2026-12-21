// go-socket proto/game.proto 의 메시지 ID와 이 클라이언트가 주고받는 메시지 스키마.
// proto 파일이 바뀌면 같이 고친다. proto.golden.test.ts 가 실제 protoc가 만든 바이트와 맞는지 확인한다.
import { f, schema } from './protobuf';

export const MsgId = {
  LOGIN_REQ: 1,
  HEARTBEAT_REQ: 2,
  HEARTBEAT_RES: 3,
  LOGIN_RES: 4,
  TOKEN_UPDATE_REQ: 5,
  USER_INFO_REQ: 6,
  USER_INFO_RES: 7,
  ERROR_RES: 9,
  WELCOME_RES: 1001,
  LIST_ROOMS_REQ: 1010,
  LIST_ROOMS_RES: 1011,
  CREATE_ROOM_REQ: 1012,
  JOIN_ROOM_REQ: 1013,
  JOINED_RES: 1014,
  LEAVE_ROOM_REQ: 1015,
  LEFT_RES: 1016,
  START_GAME_REQ: 1017,
  MOVE_TO_ROOM_NOTI: 1018,
  MOVE_TO_LOBBY_NOTI: 1019,
  ENTER_GAME_REQ: 1020,
  ENTER_GAME_RES: 1021,
  ROOM_UPDATE_NOTI: 1022,
  ROOM_CLOSED_NOTI: 1023,
  SANCTUM_START_REQ: 1200,
  SANCTUM_PLACE_REQ: 1201,
  SANCTUM_ACT_REQ: 1202,
  SANCTUM_LEAVE_REQ: 1203,
  SANCTUM_LOOK_REQ: 1204,
  SANCTUM_ROOM_NOTI: 1210,
  SANCTUM_MAP_NOTI: 1211,
  SANCTUM_PLACED_RES: 1212,
  SANCTUM_TURN_NOTI: 1213,
  SANCTUM_ACT_NOTI: 1214,
  SANCTUM_END_NOTI: 1215,
} as const;

/** ErrorCode (proto enum) 값 */
export const ErrorCode = {
  BAD_MESSAGE: 1,
  UNKNOWN_MESSAGE: 2,
  UNAUTHORIZED: 3,
  NOT_LOGGED_IN: 4,
  ALREADY_LOGGED_IN: 5,
  RATE_LIMITED: 6,
  SERVER_UNAVAILABLE: 7,
  INTERNAL: 8,
  ALREADY_IN_ROOM: 10,
  NOT_IN_ROOM: 11,
  ROOM_NOT_FOUND: 12,
  ROOM_FULL: 13,
  SERVER_FULL: 14,
  DUPLICATE_LOGIN: 15,
  NOT_ROOM_OWNER: 16,
  GAME_STARTED: 17,
  NOT_ATTENDEE: 18,
  NO_GAME_SERVER: 19,
  SERVICE_DENIED: 20,
  QUOTA_EXCEEDED: 21,
} as const;

// enum 값 ↔ 화면에서 쓰는 이름
export const PHASES = [undefined, 'waiting', 'placing', 'playing', 'ended'] as const;
export const SKILLS_BY_NUMBER = [undefined, 'strike', 'diagonal', 'smite'] as const;
export const SKILL_NUMBER = { strike: 1, diagonal: 2, smite: 3 } as const;
export const END_REASONS = [undefined, 'last_standing', 'time_up', 'abandoned', 'not_enough_players'] as const;

export const Cell = schema(f(1, 'x', 'int32'), f(2, 'y', 'int32'));
export const SanctumFence = schema(f(1, 'x', 'int32'), f(2, 'y', 'int32'), f(3, 'south', 'bool'));

export const LoginReq = schema(f(1, 'token', 'string'), f(2, 'clientPub', 'bytes'), f(3, 'orgId', 'string'));
export const LoginRes = schema(f(1, 'serverPub', 'bytes'));
export const HeartbeatReq = schema(f(1, 'clientTimeMs', 'int64'));
export const HeartbeatRes = schema(f(1, 'clientTimeMs', 'int64'), f(2, 'serverTimeMs', 'int64'));
export const ErrorRes = schema(f(1, 'code', 'enum'), f(2, 'message', 'string'), f(3, 'requestId', 'uint32'), f(4, 'retryAfterSeconds', 'uint32'));
export const TokenUpdateReq = schema(f(1, 'token', 'string'));

export const WelcomeRes = schema(f(1, 'playerId', 'string'));
export const RoomInfo = schema(f(1, 'id', 'string'), f(2, 'name', 'string'), f(3, 'players', 'int32'), f(4, 'maxPlayers', 'int32'), f(5, 'remainingMs', 'int64'));
export const ListRoomsRes = schema(f(1, 'rooms', RoomInfo, true));
export const JoinedRes = schema(f(1, 'room', RoomInfo), f(2, 'you', 'string'));
export const CreateRoomReq = schema(f(1, 'name', 'string'), f(2, 'maxPlayers', 'int32'));
export const JoinRoomReq = schema(f(1, 'roomId', 'string'));

export const SanctumCharacter = schema(
  f(1, 'playerId', 'string'),
  f(2, 'nickname', 'string'),
  f(3, 'health', 'int32'),
  f(4, 'maxHealth', 'int32'),
  f(5, 'alive', 'bool'),
  f(6, 'luck', 'int32'),
  f(7, 'shape', 'int32'),
  f(8, 'face', 'int32'),
  f(9, 'color', 'int32'),
);
export const SanctumRoomNoti = schema(
  f(1, 'phase', 'enum'),
  f(2, 'remainingMs', 'int64'),
  f(3, 'owner', 'string'),
  f(4, 'minPlayers', 'int32'),
  f(5, 'maxPlayers', 'int32'),
  f(6, 'characters', SanctumCharacter, true),
);
export const SanctumMapNoti = schema(
  f(1, 'size', 'int32'),
  f(2, 'mountains', Cell, true),
  f(3, 'fences', SanctumFence, true),
  f(4, 'sanctums', Cell, true),
  f(5, 'mapId', 'int64'),
  f(6, 'remainingMs', 'int64'),
);
export const SanctumActReq = schema(f(1, 'move', Cell), f(2, 'skill', 'enum'), f(3, 'target', Cell));
export const SanctumSkillState = schema(f(1, 'skill', 'enum'), f(2, 'cooldown', 'int32'));
export const SanctumTurnNoti = schema(f(1, 'turn', 'int32'), f(2, 'playerId', 'string'), f(3, 'remainingMs', 'int64'), f(4, 'skills', SanctumSkillState, true));
export const SanctumHit = schema(
  f(1, 'playerId', 'string'),
  f(2, 'damage', 'int32'),
  f(3, 'critical', 'bool'),
  f(4, 'multiplier', 'float'),
  f(5, 'health', 'int32'),
  f(6, 'dead', 'bool'),
);
export const SanctumActNoti = schema(
  f(1, 'turn', 'int32'),
  f(2, 'playerId', 'string'),
  f(3, 'skill', 'enum'),
  f(4, 'skipped', 'bool'),
  f(5, 'hits', SanctumHit, true),
  f(6, 'litSanctums', Cell, true),
  f(7, 'position', Cell),
);
export const SanctumResult = schema(
  f(1, 'playerId', 'string'),
  f(2, 'nickname', 'string'),
  f(3, 'health', 'int32'),
  f(4, 'alive', 'bool'),
  f(5, 'winner', 'bool'),
  f(6, 'reward', 'int64'),
  f(7, 'money', 'int64'),
);
export const SanctumEndNoti = schema(f(1, 'reason', 'enum'), f(2, 'results', SanctumResult, true));
