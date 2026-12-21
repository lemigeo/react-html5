import { Board, generateBoard, sameCell, type MapData } from './board';
import type { ActReq, Cell, Character, EndReason, Hit, Phase, RoomInfo, SanctumEvent, SanctumLink, Skill } from './protocol';
import { SKILL_ORDER, SKILLS } from './skills';

/** 서버 없이 sanctum 화면 흐름을 확인하기 위한 메모리 구현. 규칙은 go-socket games/sanctum 의 것을 따른다. */
export interface MockTiming {
  wait: number;
  place: number;
  turn: number;
  game: number;
  /** 봇이 방에 들어오기까지 */
  botJoin: number;
  /** 대기방이 정원을 기다리는 시간. 지나면 봇으로 채워 게임을 시작한다 */
  lobbyWait: number;
  /** 봇이 자기 턴에 행동하기까지 */
  botDelay: number;
}

/** 목 연결에서 캐릭터마다 다른 모양을 주는 값(난수를 쓰지 않아 흐름이 바뀌지 않는다) */
function lookOf(id: string): { shape: number; face: number; color: number } {
  const n = [...id].reduce((a, ch) => a + ch.charCodeAt(0), 0);
  return { shape: n % 3, face: (n * 3) % 8, color: (n * 7) % 10 };
}

export const DEFAULT_TIMING: MockTiming = { wait: 30_000, place: 20_000, turn: 10_000, game: 180_000, botJoin: 1_000, botDelay: 800, lobbyWait: 60_000 };

const REWARD = 100;
const MAX_HEALTH = 100;
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 6;
const PRACTICE_ID = 'practice';

interface Char {
  id: string;
  nickname: string;
  health: number;
  alive: boolean;
  luck: number;
  look: { shape: number; face: number; color: number };
  pos?: Cell;
  cooldown: Record<Skill, number>;
  bot: boolean;
}

interface Room {
  id: string;
  name: string;
  max: number;
  owner: string;
  chars: Char[];
  phase: Phase;
  deadline: number;
  gameEnd: number;
  board?: Board;
  data?: MapData;
  lit: Cell[];
  turnIdx: number;
  turnNo: number;
  turnDeadline: number;
  botAt: number;
}

export function createMockLink(opts: { me: string; timing?: Partial<MockTiming>; random?: () => number }): SanctumLink {
  const t = { ...DEFAULT_TIMING, ...opts.timing };
  const me = opts.me;
  const rnd = opts.random ?? Math.random;
  const int = (n: number) => Math.floor(rnd() * n);
  const listeners = new Set<(event: SanctumEvent) => void>();
  const money = new Map<string, number>();
  let room: Room | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let botTimer: ReturnType<typeof setTimeout> | null = null;
  let closed = false;

  const emit = (event: SanctumEvent) => listeners.forEach((l) => l(event));
  const fail = (message: string): never => {
    throw new Error(message);
  };

  const newChar = (id: string, bot: boolean): Char => ({
    id,
    nickname: `player${id}`,
    health: MAX_HEALTH,
    alive: true,
    luck: 50 + int(251),
    look: lookOf(id),
    cooldown: { strike: 0, diagonal: 0, smite: 0 },
    bot,
  });

  const roomNoti = () => {
    const r = room!;
    const now = Date.now();
    const remaining = r.phase === 'playing' ? r.gameEnd - now : r.deadline - now;
    const characters: Character[] = r.chars.map((c) => ({
      playerId: c.id,
      nickname: c.nickname,
      health: c.health,
      maxHealth: MAX_HEALTH,
      alive: c.alive,
      luck: c.id === me ? c.luck : undefined,
      ...c.look,
    }));
    return { phase: r.phase, remainingMs: Math.max(0, remaining), owner: r.owner, minPlayers: MIN_PLAYERS, maxPlayers: r.max, characters };
  };
  const emitRoom = () => emit({ type: 'room', noti: roomNoti() });

  const stopTimers = () => {
    if (timer) clearInterval(timer);
    if (botTimer) clearTimeout(botTimer);
    timer = null;
    botTimer = null;
  };

  const openRoom = (r: Room) => {
    room = r;
    stopTimers();
    timer = setInterval(tick, 100);
    emitRoom();
  };

  const closeRoom = () => {
    stopTimers();
    room = null;
  };

  const addBots = (r: Room, count: number) => {
    for (let i = 0; i < count && r.chars.length < r.max; i++) {
      r.chars.push(newChar(String(9001 + r.chars.filter((c) => c.bot).length), true));
    }
  };

  const occupied = (cell: Cell, except?: Char) => !!room!.chars.some((c) => c.alive && c !== except && c.pos && sameCell(c.pos, cell));

  const randomFreeCell = (): Cell => {
    const r = room!;
    const free: Cell[] = [];
    for (let y = 0; y < r.board!.size; y++) for (let x = 0; x < r.board!.size; x++) if (r.board!.walkable({ x, y }) && !occupied({ x, y })) free.push({ x, y });
    return free[int(free.length)];
  };

  const alive = () => room!.chars.filter((c) => c.alive);

  const finish = (reason: EndReason) => {
    const r = room!;
    r.phase = 'ended';
    const survivors = alive();
    const winner = survivors.reduce<Char | undefined>((best, c) => (!best || c.health > best.health ? c : best), undefined);
    const results = reason === 'not_enough_players' || reason === 'abandoned' ? [] : r.chars.map((c) => {
      const reward = c.alive ? REWARD : 0;
      money.set(c.id, (money.get(c.id) ?? 0) + reward);
      return { playerId: c.id, nickname: c.nickname, health: c.health, alive: c.alive, winner: c === winner, reward, money: money.get(c.id) ?? 0 };
    });
    closeRoom();
    emit({ type: 'end', noti: { reason, results } });
    emit({ type: 'lobby' });
  };

  const nextTurn = () => {
    const r = room!;
    if (alive().length <= 1) return finish('last_standing');
    do {
      r.turnIdx = (r.turnIdx + 1) % r.chars.length;
    } while (!r.chars[r.turnIdx].alive);
    const c = r.chars[r.turnIdx];
    for (const skill of SKILL_ORDER) if (c.cooldown[skill] > 0) c.cooldown[skill]--;
    const now = Date.now();
    r.turnNo++;
    r.turnDeadline = t.turn > 0 ? now + t.turn : 0; // 0: 시간 제한 없음
    r.botAt = now + t.botDelay;
    emit({
      type: 'turn',
      noti: { turn: r.turnNo, playerId: c.id, remainingMs: t.turn > 0 ? t.turn : 0, skills: SKILL_ORDER.map((skill) => ({ skill, cooldown: c.cooldown[skill] })) },
    });
  };

  const skip = () => {
    const r = room!;
    const c = r.chars[r.turnIdx];
    emit({ type: 'act', noti: { turn: r.turnNo, playerId: c.id, skipped: true, hits: [], litSanctums: r.lit } });
    nextTurn();
  };

  const roll = (base: number, luck: number) => {
    let multiplier = 1;
    const critical = int(1000) < luck;
    if (critical) multiplier = int(2) === 0 ? 1.5 : 2;
    return { damage: Math.round(base * multiplier), multiplier, critical };
  };

  const perform = (c: Char, move: Cell, skill: Skill, target?: Cell) => {
    const r = room!;
    c.pos = move;
    const area = r.board!.area(skill, move, target);
    const hits: Hit[] = [];
    for (const other of r.chars) {
      if (other === c || !other.alive || !other.pos) continue;
      if (!area.some((cell) => sameCell(cell, other.pos!))) continue;
      const { damage, multiplier, critical } = roll(SKILLS[skill].damage, c.luck);
      other.health = Math.max(0, other.health - damage);
      if (other.health === 0) other.alive = false;
      hits.push({ playerId: other.id, damage, critical, multiplier, health: other.health, dead: !other.alive });
    }
    for (const cell of area) if (r.board!.isSanctum(cell) && !r.lit.some((l) => sameCell(l, cell))) r.lit.push(cell);
    c.cooldown[skill] = SKILLS[skill].cooldown;
    emit({ type: 'act', noti: { turn: r.turnNo, playerId: c.id, skill, skipped: false, hits, litSanctums: [...r.lit], position: c.id === me ? move : undefined } });
    nextTurn();
  };

  const botAct = () => {
    const r = room!;
    const c = r.chars[r.turnIdx];
    const ready = SKILL_ORDER.filter((s) => c.cooldown[s] === 0);
    // 서버도 같다: 쓸 수 있는 스킬이 하나도 없으면 그 턴은 시간이 지나 넘어간다(봇은 바로 넘긴다).
    if (ready.length === 0) return skip();
    const moves = [c.pos!, ...r.board!.steps(c.pos!)].filter((cell) => !occupied(cell, c));
    const move = moves[int(moves.length)];
    const skill = ready[int(ready.length)];
    let target: Cell | undefined;
    if (skill === 'smite') {
      const enemies = r.chars.filter((o) => o !== c && o.alive && o.pos);
      target = enemies.length > 0 && int(2) === 0 ? enemies[int(enemies.length)].pos : { x: int(r.board!.size), y: int(r.board!.size) };
      if (target && sameCell(target, move)) target = { x: (move.x + 1) % r.board!.size, y: move.y };
    }
    perform(c, move, skill, target);
  };

  const beginPlay = () => {
    const r = room!;
    for (const c of r.chars) {
      if (!c.pos) {
        c.pos = randomFreeCell();
        if (c.id === me) emit({ type: 'placed', cell: c.pos });
      }
    }
    r.phase = 'playing';
    r.gameEnd = Date.now() + t.game;
    r.turnIdx = -1;
    emitRoom();
    nextTurn();
  };

  const startGame = () => {
    const r = room!;
    if (r.chars.length < MIN_PLAYERS) return finish('not_enough_players');
    r.data = generateBoard(r.chars.length, rnd);
    r.board = new Board(r.data);
    r.phase = 'placing';
    r.deadline = Date.now() + t.place;
    emitRoom();
    emit({ type: 'map', noti: { ...r.data, mapId: 1, remainingMs: t.place } });
    for (const c of r.chars) if (c.bot) c.pos = randomFreeCell();
  };

  function tick() {
    if (!room) return;
    const r = room;
    const now = Date.now();
    if (r.phase === 'waiting') {
      if (now >= r.deadline) startGame();
    } else if (r.phase === 'placing') {
      if (now >= r.deadline) beginPlay();
    } else if (r.phase === 'playing') {
      if (now >= r.gameEnd) return finish('time_up');
      if (t.turn > 0 && now >= r.turnDeadline) return skip();
      if (r.chars[r.turnIdx].bot && now >= r.botAt) botAct();
    }
  }

  /** 로비의 대기방(게임 서버로 가기 전). 서버의 JOINED_RES / ROOM_UPDATE_NOTI / START_GAME_REQ 단계에 해당한다. */
  let lobby: { name: string; max: number; owner: boolean; players: number } | null = null;
  let lobbyTimer: ReturnType<typeof setTimeout> | null = null;
  let lobbyEndTimer: ReturnType<typeof setTimeout> | null = null;
  let lobbyEnds = 0;

  const emitLobby = () => emit({ type: 'lobbyRoom', room: { id: 'lobby', name: lobby!.name, players: lobby!.players, maxPlayers: lobby!.max, remainingMs: lobbyEnds ? Math.max(1, lobbyEnds - Date.now()) : 0 }, owner: lobby!.owner });

  const leaveLobby = () => {
    if (lobbyTimer) clearTimeout(lobbyTimer);
    if (lobbyEndTimer) clearTimeout(lobbyEndTimer);
    lobbyTimer = null;
    lobbyEndTimer = null;
    lobby = null;
  };

  /** 로비 대기방의 사람들을 게임 서버의 방으로 옮긴다(START_GAME_REQ → MOVE_TO_ROOM_NOTI → ENTER_GAME_REQ). */
  const moveToGame = () => {
    const l = lobby!;
    leaveLobby();
    const r: Room = {
      id: String(Date.now()), name: l.name, max: l.max, owner: l.owner ? me : '9001', chars: [], phase: 'waiting', deadline: Date.now() + t.wait,
      gameEnd: 0, lit: [], turnIdx: -1, turnNo: 0, turnDeadline: 0, botAt: 0,
    };
    if (l.owner) r.chars.push(newChar(me, false));
    addBots(r, l.players - r.chars.length - (l.owner ? 0 : 1));
    if (!l.owner) r.chars.push(newChar(me, false));
    openRoom(r);
  };

  const requireRoom = (phase: Phase): Room => {
    if (!room) return fail('방에 들어가 있지 않습니다.');
    if (room.phase !== phase) return fail('지금은 할 수 없는 요청입니다.');
    return room;
  };

  return {
    me,
    async listRooms(): Promise<RoomInfo[]> {
      if (room || lobby) return [];
      return [{ id: PRACTICE_ID, name: '연습방 (봇 2명)', players: 3, maxPlayers: MAX_PLAYERS }];
    },
    async createRoom(name, maxPlayers) {
      if (room || lobby) fail('이미 방에 들어가 있습니다.');
      if (!name.trim()) fail('방 이름을 입력하세요.');
      if (maxPlayers < MIN_PLAYERS || maxPlayers > MAX_PLAYERS) fail(`인원은 ${MIN_PLAYERS}~${MAX_PLAYERS}명이어야 합니다.`);
      lobby = { name: name.trim(), max: maxPlayers, owner: true, players: 1 };
      lobbyEnds = Date.now() + t.lobbyWait;
      emitLobby();
      // 대기 시간이 끝나면 빈 자리를 봇으로 채우고 게임을 시작한다
      lobbyEndTimer = setTimeout(() => {
        if (!lobby) return;
        lobby.players = lobby.max;
        moveToGame();
      }, t.lobbyWait);
      // 다른 사람이 들어온다(봇 2명)
      lobbyTimer = setTimeout(() => {
        if (!lobby) return;
        lobby.players = lobby.max; // 정원이 차야 시작할 수 있으므로 봇이 정원까지 채운다
        emitLobby();
      }, t.botJoin);
    },
    async joinRoom(id) {
      if (room || lobby) fail('이미 방에 들어가 있습니다.');
      if (id !== PRACTICE_ID) fail('방을 찾을 수 없습니다.');
      lobby = { name: '연습방', max: MAX_PLAYERS, owner: false, players: 3 };
      lobbyEnds = 0;
      emitLobby();
      // 방장(봇)이 곧 게임을 시작한다
      lobbyTimer = setTimeout(() => {
        if (lobby) moveToGame();
      }, t.botJoin);
    },
    async leave() {
      if (!room && !lobby) return;
      leaveLobby();
      closeRoom();
      emit({ type: 'lobby' });
    },
    async startGame() {
      if (!lobby) fail('로비의 대기방에 있지 않습니다.');
      if (!lobby!.owner) fail('방장만 게임을 시작할 수 있습니다.');
      moveToGame();
    },
    async start() {
      const r = requireRoom('waiting');
      if (r.owner !== me) fail('방장만 게임을 시작할 수 있습니다.');
      startGame();
    },
    async setLook(look) {
      const r = requireRoom('waiting');
      r.chars.find((c) => c.id === me)!.look = { ...look };
      emitRoom();
    },
    async place(cell) {
      const r = requireRoom('placing');
      const mine = r.chars.find((c) => c.id === me)!;
      if (!r.board!.walkable(cell)) fail('갈 수 없는 칸입니다.');
      if (occupied(cell, mine)) fail('다른 캐릭터가 있는 칸입니다.');
      mine.pos = cell;
      emit({ type: 'placed', cell });
      if (r.chars.every((c) => c.pos)) beginPlay();
    },
    async act(req: ActReq) {
      const r = requireRoom('playing');
      const c = r.chars[r.turnIdx];
      if (c.id !== me) fail('내 차례가 아닙니다.');
      if (!SKILL_ORDER.includes(req.skill)) fail('알 수 없는 스킬입니다.');
      if (c.cooldown[req.skill] > 0) fail('아직 쓸 수 없는 스킬입니다.');
      if (!r.board!.canMove(c.pos!, req.move)) fail('갈 수 없는 칸입니다.');
      if (occupied(req.move, c)) fail('다른 캐릭터가 있는 칸입니다.');
      if (req.skill === 'smite' && (!req.target || !r.board!.in(req.target) || sameCell(req.target, req.move))) fail('강타할 칸을 고르세요.');
      perform(c, req.move, req.skill, req.target);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    close() {
      if (closed) return;
      closed = true;
      leaveLobby();
      closeRoom();
      listeners.clear();
    },
  };
}
