import { useEffect, useState } from 'react';

/** interval(ms)마다 현재 시각을 갱신한다. 카운트다운 표시용. */
export function useNow(interval = 250): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), interval);
    return () => clearInterval(id);
  }, [interval]);
  return now;
}

export const secondsLeft = (deadline: number, now: number) => Math.max(0, Math.ceil((deadline - now) / 1000));
