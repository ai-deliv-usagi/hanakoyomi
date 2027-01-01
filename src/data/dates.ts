const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'] as const;
const pad = (value: number) => String(value).padStart(2, '0');

export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 実在する日付だけを受け付ける。`2026-02-31` などは null。 */
export function parseDateKey(key: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return toDateKey(date) === key ? date : null;
}

export function addDays(key: string, days: number): string {
  const date = parseDateKey(key)!;
  date.setDate(date.getDate() + days);
  return toDateKey(date);
}

/** 同じ月日の、指定した年数だけ前の日。2月29日は28日にする。 */
export function yearsBefore(key: string, years: number): string {
  const moved = `${Number(key.slice(0, 4)) - years}${key.slice(4)}`;
  return parseDateKey(moved) ? moved : moved.replace('-02-29', '-02-28');
}

export function formatDay(key: string): string {
  const date = parseDateKey(key)!;
  return `${date.getMonth() + 1}月${date.getDate()}日（${WEEKDAYS[date.getDay()]}）`;
}

/** 1/1（金）。今年でなければ年も付ける。 */
export function formatDate(key: string, today: string): string {
  const date = parseDateKey(key)!;
  const year = key.slice(0, 4) === today.slice(0, 4) ? '' : `${date.getFullYear()}/`;
  return `${year}${date.getMonth() + 1}/${date.getDate()}（${WEEKDAYS[date.getDay()]}）`;
}

/** HH:MM */
export function toTime(timestamp: number): string {
  const date = new Date(timestamp);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
