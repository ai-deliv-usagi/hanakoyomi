import { useEffect, useState } from 'react';
import { ensureObservations } from './observations';

/** 花粉と天気の不足分を取りに行く。結果はDBに入るので、表示側は useLiveQuery で受け取る。 */
export function useObservations(dates: string[], cityCode: string | undefined): {
  failed: boolean;
  /** この日付と地域について、1回目の取得が済んだか。 */
  settled: boolean;
} {
  const [failed, setFailed] = useState(false);
  const key = dates.join();
  const request = `${cityCode}:${key}`;
  const [done, setDone] = useState('');
  useEffect(() => {
    if (!cityCode) return;
    let active = true;
    const run = () =>
      ensureObservations(key.split(','))
        .then(
          () => active && setFailed(false),
          () => active && setFailed(true),
        )
        .then(() => active && setDone(request));
    const onVisible = () => {
      if (document.visibilityState === 'visible') void run();
    };
    void run();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', run);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', run);
    };
  }, [key, cityCode, request]);
  return { failed, settled: done === request };
}
