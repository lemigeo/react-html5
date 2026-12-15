export interface Point {
  x: number;
  y: number;
}

const SPEED = 200; // px/초

/** 눌린 방향키와 경과 시간(초)으로 다음 위치를 계산한다. 영역 밖으로 나가지 않는다. */
export function move(
  position: Point,
  keys: ReadonlySet<string>,
  seconds: number,
  bounds: Point,
): Point {
  const dx = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
  const dy = Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'));
  const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);
  return {
    x: clamp(position.x + dx * SPEED * seconds, bounds.x),
    y: clamp(position.y + dy * SPEED * seconds, bounds.y),
  };
}
