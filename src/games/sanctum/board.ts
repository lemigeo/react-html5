import type { Cell, Fence, Skill } from './protocol';

export interface MapData {
  size: number;
  mountains: Cell[];
  fences: Fence[];
  sanctums: Cell[];
}

export const sameCell = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;

const EIGHT = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
const DIAGONALS = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
const ORTHOGONAL = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/** 플레이어 수에 따른 한 변의 칸 수: 2명 5, 6명 9 (games/sanctum/board.go SizeFor) */
export function sizeFor(players: number): number {
  return Math.min(9, Math.max(5, players + 3));
}

/** 게임이 시작될 때 서버가 알려 주는 지도. 이동 가능 여부와 스킬 범위를 서버와 같은 규칙으로 계산한다. */
export class Board {
  readonly size: number;
  private readonly mountain: boolean[];
  private readonly east: boolean[];
  private readonly south: boolean[];
  private readonly sanctum: boolean[];

  constructor(data: MapData) {
    this.size = data.size;
    const n = data.size * data.size;
    this.mountain = new Array<boolean>(n).fill(false);
    this.east = new Array<boolean>(n).fill(false);
    this.south = new Array<boolean>(n).fill(false);
    this.sanctum = new Array<boolean>(n).fill(false);
    for (const c of data.mountains) if (this.in(c)) this.mountain[this.index(c)] = true;
    for (const c of data.sanctums) if (this.in(c)) this.sanctum[this.index(c)] = true;
    for (const f of data.fences) if (this.in(f)) (f.south ? this.south : this.east)[this.index(f)] = true;
  }

  private index(c: Cell): number {
    return c.y * this.size + c.x;
  }

  in(c: Cell): boolean {
    return c.x >= 0 && c.y >= 0 && c.x < this.size && c.y < this.size;
  }

  isMountain(c: Cell): boolean {
    return this.in(c) && this.mountain[this.index(c)];
  }

  isSanctum(c: Cell): boolean {
    return this.in(c) && this.sanctum[this.index(c)];
  }

  walkable(c: Cell): boolean {
    return this.in(c) && !this.mountain[this.index(c)];
  }

  /** 이웃한 두 칸 사이에 울타리가 있는지 */
  fenceBetween(a: Cell, b: Cell): boolean {
    if (a.y === b.y && b.x === a.x + 1) return this.east[this.index(a)];
    if (a.y === b.y && a.x === b.x + 1) return this.east[this.index(b)];
    if (a.x === b.x && b.y === a.y + 1) return this.south[this.index(a)];
    if (a.x === b.x && a.y === b.y + 1) return this.south[this.index(b)];
    return false;
  }

  /** 제자리이거나, 울타리 없이 상하좌우 한 칸 옆의 걸을 수 있는 칸이면 이동할 수 있다. */
  canMove(from: Cell, to: Cell): boolean {
    if (!this.walkable(from) || !this.walkable(to)) return false;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    if (dx === 0 && dy === 0) return true;
    if (Math.abs(dx) + Math.abs(dy) !== 1) return false;
    return !this.fenceBetween(from, to);
  }

  /** from에서 한 걸음에 갈 수 있는 칸(제자리 제외) */
  steps(from: Cell): Cell[] {
    return ORTHOGONAL.map(([dx, dy]) => ({ x: from.x + dx, y: from.y + dy })).filter((c) => this.canMove(from, c) && !sameCell(from, c));
  }

  /** 스킬이 덮는 칸. 자기 칸은 포함하지 않고, 산과 울타리는 스킬을 막지 않는다. */
  area(skill: Skill, from: Cell, target?: Cell): Cell[] {
    const out: Cell[] = [];
    if (skill === 'strike') {
      for (const [dx, dy] of EIGHT) {
        const c = { x: from.x + dx, y: from.y + dy };
        if (this.in(c)) out.push(c);
      }
    } else if (skill === 'diagonal') {
      for (const [dx, dy] of DIAGONALS) {
        for (let c = { x: from.x + dx, y: from.y + dy }; this.in(c); c = { x: c.x + dx, y: c.y + dy }) out.push(c);
      }
    } else if (target && this.in(target) && !sameCell(target, from)) {
      out.push(target);
    }
    return out;
  }

  /** 걸을 수 있는 모든 칸이 서로 이어져 있는지 */
  connected(): boolean {
    const open: Cell[] = [];
    for (let y = 0; y < this.size; y++) for (let x = 0; x < this.size; x++) if (this.walkable({ x, y })) open.push({ x, y });
    if (open.length === 0) return false;
    const seen = new Set<number>([this.index(open[0])]);
    const stack = [open[0]];
    while (stack.length > 0) {
      const c = stack.pop()!;
      for (const next of this.steps(c)) {
        if (!seen.has(this.index(next))) {
          seen.add(this.index(next));
          stack.push(next);
        }
      }
    }
    return seen.size === open.length;
  }
}

function shuffle<T>(items: T[], rnd: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * 서버를 흉내 내는 mockLink가 쓰는 지도 생성. 산 12%, 울타리 15%, 성소 10%(최소 3)이고
 * 걸을 수 있는 모든 칸이 이어지도록 한다.
 */
export function generateBoard(players: number, rnd: () => number = Math.random): MapData {
  const size = sizeFor(players);
  const cells: Cell[] = [];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) cells.push({ x, y });
  let data: MapData = { size, mountains: [], fences: [], sanctums: [] };

  const wantMountains = Math.round(cells.length * 0.12);
  for (const c of shuffle(cells, rnd)) {
    if (data.mountains.length >= wantMountains) break;
    const next = { ...data, mountains: [...data.mountains, c] };
    if (new Board(next).connected()) data = next;
  }

  const board = new Board(data);
  const edges: Fence[] = [];
  for (const c of cells) {
    if (!board.walkable(c)) continue;
    if (board.walkable({ x: c.x + 1, y: c.y })) edges.push({ ...c, south: false });
    if (board.walkable({ x: c.x, y: c.y + 1 })) edges.push({ ...c, south: true });
  }
  const wantFences = Math.round(cells.length * 0.15);
  for (const f of shuffle(edges, rnd)) {
    if (data.fences.length >= wantFences) break;
    const next = { ...data, fences: [...data.fences, f] };
    if (new Board(next).connected()) data = next;
  }

  const open = cells.filter((c) => board.walkable(c));
  const sanctums = Math.max(3, Math.round(cells.length * 0.1));
  data = { ...data, sanctums: shuffle(open, rnd).slice(0, sanctums) };
  return data;
}
