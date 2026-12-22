// go-socket proto/game.proto 의 sanctum 메시지(1200~1299)와 로비 메시지(1010~1023)를 화면이 쓰기 좋은 형태로 옮긴 것.
// 필드 이름은 proto와 같은 의미이고(snake_case → camelCase), enum은 문자열로 둔다.
// 실제 서버에 붙일 때는 SanctumLink 구현체가 protobuf 메시지와 이 타입 사이를 변환한다.

export interface Cell {
  x: number;
  y: number;
}

/** (x, y) 칸의 동쪽 모서리, south가 true이면 남쪽 모서리에 있는 울타리 */
export interface Fence {
  x: number;
  y: number;
  south: boolean;
}

export type Phase = 'waiting' | 'placing' | 'playing' | 'ended';
export type Skill = 'strike' | 'diagonal' | 'smite';
export type EndReason = 'last_standing' | 'time_up' | 'abandoned' | 'not_enough_players';

export interface Character {
  playerId: string;
  nickname: string;
  health: number;
  maxHealth: number;
  alive: boolean;
  /** 크리티컬 확률(1/1000). 서버는 본인에게만 알려 준다. */
  luck?: number;
  /** 당고 모양·얼굴·색깔. 모두에게 보인다. */
  shape?: number;
  face?: number;
  color?: number;
}

/** SANCTUM_ROOM_NOTI */
export interface RoomNoti {
  phase: Phase;
  remainingMs: number;
  owner: string;
  minPlayers: number;
  maxPlayers: number;
  characters: Character[];
}

/** SANCTUM_MAP_NOTI */
export interface MapNoti {
  size: number;
  mountains: Cell[];
  fences: Fence[];
  sanctums: Cell[];
  mapId: number;
  remainingMs: number;
}

export interface SkillState {
  skill: Skill;
  cooldown: number;
}

/** SANCTUM_TURN_NOTI */
export interface TurnNoti {
  turn: number;
  playerId: string;
  remainingMs: number;
  skills: SkillState[];
}

export interface Hit {
  playerId: string;
  damage: number;
  critical: boolean;
  multiplier: number;
  health: number;
  dead: boolean;
}

/** SANCTUM_ACT_NOTI. position은 행동한 본인에게만 온다. */
export interface ActNoti {
  turn: number;
  playerId: string;
  skill?: Skill;
  skipped: boolean;
  hits: Hit[];
  litSanctums: Cell[];
  position?: Cell;
}

export interface Result {
  playerId: string;
  nickname: string;
  health: number;
  alive: boolean;
  winner: boolean;
  reward: number;
  money: number;
}

/** SANCTUM_END_NOTI */
export interface EndNoti {
  reason: EndReason;
  results: Result[];
}

/** SANCTUM_ACT_REQ: move는 마지막으로 서 있을 칸(제자리 포함), target은 강타에서만 쓴다. */
export interface ActReq {
  move: Cell;
  skill: Skill;
  target?: Cell;
}

/** LIST_ROOMS_RES 의 방 하나 */
export interface RoomInfo {
  id: string;
  name: string;
  players: number;
  maxPlayers: number;
  /** 대기방: 서버가 게임을 자동으로 시작하기까지 남은 ms(받은 시각 기준). 없거나 0이면 제한 없음 */
  remainingMs?: number;
}

export type SanctumEvent =
  /** 로비의 대기방(JOINED_RES, ROOM_UPDATE_NOTI): 아직 게임 서버로 가기 전. owner는 방을 만든 사람(START_GAME_REQ 가능) */
  | { type: 'lobbyRoom'; room: RoomInfo; owner: boolean }
  | { type: 'room'; noti: RoomNoti }
  | { type: 'map'; noti: MapNoti }
  | { type: 'placed'; cell: Cell }
  | { type: 'turn'; noti: TurnNoti }
  | { type: 'act'; noti: ActNoti }
  | { type: 'end'; noti: EndNoti }
  /** MOVE_TO_LOBBY_NOTI / ROOM_CLOSED_NOTI / LEFT_RES: 방에서 로비로 돌아왔다 */
  | { type: 'lobby' }
  /** 요청이 거절되었다(ERROR_RES). 응답을 기다리는 요청이 없을 때 알림으로 온다. */
  | { type: 'error'; message: string }
  /** 서버와의 연결이 끊어졌다. 새 연결을 만들어야 한다. */
  | { type: 'closed'; reason: string };

/**
 * 화면이 쓰는 sanctum 연결. 요청은 Promise, 서버가 보내는 알림은 subscribe로 받는다.
 * 요청이 거절되면(ERROR_RES) Promise가 Error(사용자에게 보여 줄 메시지)로 거절된다.
 */
export interface SanctumLink {
  /** 서버가 쓰는 내 플레이어 ID */
  readonly me: string;
  listRooms(): Promise<RoomInfo[]>;
  createRoom(name: string, maxPlayers: number): Promise<void>;
  joinRoom(id: string): Promise<void>;
  /** 대기방·게임 중 나가기(LEAVE_ROOM_REQ), 죽은 뒤 로비로 가기(SANCTUM_LEAVE_REQ) */
  leave(): Promise<void>;
  /** START_GAME_REQ: 로비 대기방을 만든 사람이 게임을 시작한다(모두 게임 서버로 옮겨 감) */
  startGame(): Promise<void>;
  /** SANCTUM_START_REQ: 게임 서버의 대기 단계에서 방장이 30초를 기다리지 않고 시작한다 */
  start(): Promise<void>;
  /** SANCTUM_LOOK_REQ: 게임 서버의 대기 단계에서 내 당고 모양을 서버(DB)에 저장한다 */
  setLook(look: { shape: number; face: number; color: number }): Promise<void>;
  /** SANCTUM_PLACE_REQ */
  place(cell: Cell): Promise<void>;
  /** SANCTUM_ACT_REQ */
  act(req: ActReq): Promise<void>;
  subscribe(listener: (event: SanctumEvent) => void): () => void;
  close(): void;
}
