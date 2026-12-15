import { useEffect, useRef } from 'react';
import { move } from './movement';

const WIDTH = 640;
const HEIGHT = 360;
const SIZE = 24;

/** 게임 루프의 상태는 React state에 넣지 않고 effect 안에서 관리한다. */
export function GameCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const context = ref.current?.getContext('2d');
    if (!context) return;

    const keys = new Set<string>();
    let position = { x: (WIDTH - SIZE) / 2, y: (HEIGHT - SIZE) / 2 };
    let previous = performance.now();
    let frame = 0;

    const down = (event: KeyboardEvent) => {
      if (!event.key.startsWith('Arrow')) return;
      event.preventDefault();
      keys.add(event.key);
    };
    const up = (event: KeyboardEvent) => keys.delete(event.key);
    const reset = () => keys.clear();

    const loop = (now: number) => {
      // 백그라운드 탭에서 돌아왔을 때 크게 튀지 않도록 경과 시간을 제한한다.
      const seconds = Math.min((now - previous) / 1000, 0.05);
      previous = now;
      position = move(position, keys, seconds, { x: WIDTH - SIZE, y: HEIGHT - SIZE });

      context.fillStyle = '#111';
      context.fillRect(0, 0, WIDTH, HEIGHT);
      context.fillStyle = '#4ade80';
      context.fillRect(position.x, position.y, SIZE, SIZE);
      frame = requestAnimationFrame(loop);
    };

    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', reset);
    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', reset);
    };
  }, []);

  return <canvas ref={ref} width={WIDTH} height={HEIGHT} style={{ maxWidth: '100%' }} />;
}
