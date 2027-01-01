import { useEffect, useState, useSyncExternalStore } from 'react';
import { parseDateKey, toDateKey } from './data/dates';

export type Route =
  | { page: 'day'; date: string }
  | { page: 'calendar' }
  | { page: 'last-year'; date: string }
  | { page: 'settings' };

/** URLの # 以降で画面を切り替える。スマホの「戻る」操作がそのまま使える。 */
export function useRoute(today: string): Route {
  const hash = useSyncExternalStore(
    (onChange) => {
      window.addEventListener('hashchange', onChange);
      return () => window.removeEventListener('hashchange', onChange);
    },
    () => window.location.hash,
  );

  const path = hash.replace(/^#\//, '');
  if (path === 'calendar' || path === 'settings') return { page: path };
  const [page, date = ''] = path.split('/');
  return { page: page === 'last-year' ? page : 'day', date: parseDateKey(date) && date <= today ? date : today };
}

/** 今日は日付なしのURLにして、日付が変わったら自動で追従させる。 */
export function dayHref(date: string, today: string): string {
  return date >= today ? '#/' : `#/day/${date}`;
}

/** 見ている日の「去年の今ごろ」。 */
export function lastYearHref(date: string, today: string): string {
  return date >= today ? '#/last-year' : `#/last-year/${date}`;
}

/** 開いたまま日付をまたいでも正しい「今日」。 */
export function useToday(): string {
  const [today, setToday] = useState(() => toDateKey(new Date()));
  useEffect(() => {
    const update = () => setToday(toDateKey(new Date()));
    const timer = setInterval(update, 30_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  return today;
}
