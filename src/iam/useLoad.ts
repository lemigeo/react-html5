import { useCallback, useEffect, useState } from 'react';
import { messageOf } from './messages';

/** 비동기로 불러온 값과 오류, 다시 불러오기. deps 가 바뀌면 다시 불러온다. */
export function useLoad<T>(load: () => Promise<T>, deps: readonly unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    load()
      .then((value) => {
        if (!alive) return;
        setData(value);
        setError('');
      })
      .catch((e) => alive && setError(messageOf(e)));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, ...deps]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, reload };
}

/** 변경 요청을 실행하고 성공하면 onDone, 실패하면 메시지를 돌려준다. */
export async function attempt(task: () => Promise<unknown>, onDone: () => void, onError: (message: string) => void) {
  try {
    await task();
    onError('');
    onDone();
  } catch (e) {
    onError(messageOf(e));
  }
}
