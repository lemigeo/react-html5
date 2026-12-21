import { useMemo } from 'react';
import { Board, sameCell, type MapData } from './board';
import type { Cell } from './protocol';
import { hasWebGL, type Look } from './dango';
import { Board3D } from './Board3D';
import './sanctum.css';

interface Props {
  map: MapData;
  lit: Cell[];
  /** 내 캐릭터 위치 (서버는 본인에게만 알려 준다) */
  mine?: Cell;
  /** 이동·시작 칸으로 고른 칸 */
  selected?: Cell;
  /** 강타 대상으로 고른 칸 */
  target?: Cell;
  /** 고를 수 있는 칸을 강조 */
  options?: Cell[];
  /** 고른 스킬이 덮는 칸 미리보기 */
  preview?: Cell[];
  /** 내 당고 모양(3D 보드에서 내 위치에 서는 캐릭터) */
  look?: Look;
  onCell?: (cell: Cell) => void;
}

const has = (cells: Cell[] | undefined, c: Cell) => !!cells?.some((x) => sameCell(x, c));

/** 3D 를 그릴 수 있으면 3D 지도, 아니면 2D 칸 지도. */
export function BoardView(props: Props) {
  return hasWebGL() ? <Board3D {...props} /> : <BoardGrid {...props} />;
}

/** N x N 지도(2D). 울타리는 칸 사이의 굵은 선, 산은 ▲, 성소는 ✦(켜지면 ★). */
function BoardGrid({ map, lit, mine, selected, target, options, preview, onCell }: Props) {
  const board = useMemo(() => new Board(map), [map]);
  const cells: Cell[] = [];
  for (let y = 0; y < map.size; y++) for (let x = 0; x < map.size; x++) cells.push({ x, y });

  return (
    <div className="board" role="grid" aria-label="지도" style={{ gridTemplateColumns: `repeat(${map.size}, 44px)` }}>
      {cells.map((c) => {
        const mountain = board.isMountain(c);
        const sanctum = board.isSanctum(c);
        const isLit = has(lit, c);
        const classes = ['cell'];
        if (mountain) classes.push('mountain');
        if (sanctum) classes.push(isLit ? 'sanctum lit' : 'sanctum');
        if (has(options, c)) classes.push('option');
        if (has(preview, c)) classes.push('preview');
        if (selected && sameCell(selected, c)) classes.push('selected');
        if (target && sameCell(target, c)) classes.push('target');
        if (board.fenceBetween(c, { x: c.x + 1, y: c.y })) classes.push('fence-e');
        if (board.fenceBetween(c, { x: c.x - 1, y: c.y })) classes.push('fence-w');
        if (board.fenceBetween(c, { x: c.x, y: c.y + 1 })) classes.push('fence-s');
        if (board.fenceBetween(c, { x: c.x, y: c.y - 1 })) classes.push('fence-n');
        const isMine = !!mine && sameCell(mine, c);
        const words = [`${c.x},${c.y}`];
        if (mountain) words.push('산');
        if (sanctum) words.push(isLit ? '켜진 성소' : '성소');
        if (isMine) words.push('내 위치');
        if (target && sameCell(target, c)) words.push('강타 대상');
        const symbol = isMine ? '●' : mountain ? '▲' : sanctum ? (isLit ? '★' : '✦') : '';
        return (
          <button
            key={`${c.x}-${c.y}`}
            type="button"
            role="gridcell"
            className={classes.join(' ')}
            aria-label={words.join(' ')}
            disabled={!onCell || mountain}
            onClick={() => onCell?.(c)}
          >
            {symbol}
          </button>
        );
      })}
    </div>
  );
}
