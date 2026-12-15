import type { ActNoti, Cell, EndNoti, Hit, MapNoti, RoomInfo, RoomNoti, SanctumEvent, Skill, TurnNoti } from './protocol';

export interface LogEntry {
  turn: number;
  actor: string;
  skill?: Skill;
  skipped: boolean;
  hits: Hit[];
}

/** 서버 알림을 모아 둔 화면 상태. 마감 시각(…At)은 알림을 받은 시각 + remainingMs 이다. */
export interface SanctumState {
  me: string;
  /** 게임 서버의 방에 들어가 있는가 (false이면 로비 또는 로비의 대기방) */
  inRoom: boolean;
  /** 로비의 대기방(게임 서버로 가기 전) */
  lobbyRoom?: { room: RoomInfo; owner: boolean };
  /** 연결이 끊어진 이유 */
  closed?: string;
  room?: RoomNoti;
  roomDeadline: number;
  map?: MapNoti;
  mapDeadline: number;
  position?: Cell;
  turn?: TurnNoti;
  turnDeadline: number;
  lit: Cell[];
  log: LogEntry[];
  end?: EndNoti;
}

export const initialState = (me: string): SanctumState => ({
  me,
  inRoom: false,
  roomDeadline: 0,
  mapDeadline: 0,
  turnDeadline: 0,
  lit: [],
  log: [],
});

export type Action = SanctumEvent | { type: 'reset' };

const LOG_LIMIT = 40;

function applyAct(s: SanctumState, noti: ActNoti): SanctumState {
  const hits = new Map(noti.hits.map((h) => [h.playerId, h]));
  const room = s.room && {
    ...s.room,
    characters: s.room.characters.map((c) => {
      const hit = hits.get(c.playerId);
      return hit ? { ...c, health: hit.health, alive: !hit.dead } : c;
    }),
  };
  const entry: LogEntry = { turn: noti.turn, actor: noti.playerId, skill: noti.skill, skipped: noti.skipped, hits: noti.hits };
  return {
    ...s,
    room,
    lit: noti.litSanctums,
    position: noti.position && noti.playerId === s.me ? noti.position : s.position,
    log: [...s.log, entry].slice(-LOG_LIMIT),
  };
}

function applyEnd(s: SanctumState, noti: EndNoti): SanctumState {
  return { ...s, end: noti, turn: undefined };
}

/** 결과 화면이 떠 있는 동안에는 로비 이동 알림이 와도 화면을 유지한다. 닫을 때 reset 한다. */
export function reduce(s: SanctumState, action: Action, now: number): SanctumState {
  switch (action.type) {
    case 'reset':
      return initialState(s.me);
    case 'lobbyRoom':
      return { ...s, lobbyRoom: { room: action.room, owner: action.owner } };
    case 'error':
      return s;
    case 'closed':
      return { ...s, closed: action.reason };
    case 'room':
      return { ...s, inRoom: true, room: action.noti, roomDeadline: now + action.noti.remainingMs };
    case 'map':
      return { ...s, map: action.noti, mapDeadline: now + action.noti.remainingMs, lit: [] };
    case 'placed':
      return { ...s, position: action.cell };
    case 'turn':
      return { ...s, turn: action.noti, turnDeadline: now + action.noti.remainingMs };
    case 'act':
      return applyAct(s, action.noti);
    case 'end':
      return applyEnd(s, action.noti);
    case 'lobby':
      return s.end ? { ...s, inRoom: false, lobbyRoom: undefined, turn: undefined } : { ...initialState(s.me), closed: s.closed };
  }
}

/** 지금 보여 줄 단계. 결과가 있으면 로비로 돌아간 뒤에도 'ended' */
export function stepOf(s: SanctumState): 'lobby' | 'waiting' | 'placing' | 'playing' | 'ended' {
  if (s.end) return 'ended';
  if (s.inRoom && s.room) return s.room.phase === 'ended' ? 'ended' : s.room.phase;
  return s.lobbyRoom ? 'waiting' : 'lobby';
}
