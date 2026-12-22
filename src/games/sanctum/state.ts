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
  /** 대기방에서 게임이 자동으로 시작되는 시각(ms). 0이면 제한 없음 */
  lobbyDeadline: number;
  /** 연결이 끊어진 이유 */
  closed?: string;
  room?: RoomNoti;
  roomDeadline: number;
  map?: MapNoti;
  mapDeadline: number;
  position?: Cell;
  turn?: TurnNoti;
  /** 턴 마감 시각. 0 이면 시간 제한 없이 행동할 때까지 기다린다. */
  turnDeadline: number;
  lit: Cell[];
  log: LogEntry[];
  end?: EndNoti;
}

export const initialState = (me: string): SanctumState => ({
  me,
  inRoom: false,
  lobbyDeadline: 0,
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
      return { ...s, lobbyRoom: { room: action.room, owner: action.owner }, lobbyDeadline: action.room.remainingMs ? now + action.room.remainingMs : 0 };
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
      return { ...s, turn: action.noti, turnDeadline: action.noti.remainingMs ? now + action.noti.remainingMs : 0 };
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

/** 대기방 안내 문구. 정원이 다 차야 게임을 시작할 수 있다. */
export function waitingText(owner: boolean, players: number, max: number): string {
  if (players >= max) return owner ? '모두 모였습니다. 게임을 시작하세요.' : '모두 모였습니다. 방장이 게임을 시작하기를 기다리는 중입니다.';
  return owner ? `${max - players}명이 더 들어오면 게임을 시작할 수 있습니다.` : `${max - players}명이 더 모이기를 기다리는 중입니다.`;
}

/** 남은 초를 m:ss 로 */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** 대기방의 시작 시간 안내. 시간이 끝나면 부족한 자리를 봇으로 채우고 잠시 뒤 시작한다. */
export function startsInText(secondsLeft: number): string {
  if (secondsLeft <= 0) return '시간이 끝났습니다. 빈 자리를 봇으로 채우고 곧 게임이 시작됩니다.';
  return `${clock(secondsLeft)} 후에 게임이 시작됩니다. 부족한 인원은 봇이 채웁니다.`;
}
