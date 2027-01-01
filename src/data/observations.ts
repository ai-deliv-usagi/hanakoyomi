import { addDays, toDateKey } from './dates';
import { db, getPlace } from './db';
import { fetchPollen } from './pollen';
import { placeName } from './types';
import { fetchWeather } from './weather';

const RETRY_AFTER_MS = 30 * 60_000;
let queue: Promise<unknown> = Promise.resolve();

/**
 * 指定した日の花粉と天気のうち、まだないものを取得して保存する。
 * 提供元に負担をかけないよう、確定した日は取り直さず、それ以外も30分は間を空ける。
 */
export function ensureObservations(dates: string[]): Promise<void> {
  // 画面を続けて切り替えても、同じ日を二重に取りに行かないよう順番に処理する。
  const run = queue.then(() => ensure(dates));
  queue = run.catch(() => {});
  return run;
}

async function ensure(dates: string[]): Promise<void> {
  const place = await getPlace();
  if (!place) return;
  const now = Date.now();
  const today = toDateKey(new Date(now));
  // 前日分は観測の反映が遅れることがあるので、2日前から確定とみなす。
  const isFinal = (date: string) => date < addDays(today, -1);
  const wanted = [...new Set(dates)].filter((date) => date <= today).sort();
  const missing = (rows: ({ final: boolean; fetchedAt: number } | undefined)[]) =>
    wanted.filter((_, i) => !rows[i]?.final && now - (rows[i]?.fetchedAt ?? 0) >= RETRY_AFTER_MS);

  const pollenDates = missing(await db.pollen.bulkGet(wanted));
  const weatherDates = missing(await db.weather.bulkGet(wanted));

  const results = await Promise.allSettled([
    eachMonth(pollenDates, async (month) => {
      const totals = await fetchPollen(place.cityCode, month[0]!, month.at(-1)!);
      await db.pollen.bulkPut(
        month.map((date) => {
          const count = totals.get(date) ?? null;
          // 公開が遅れることもあるので、データがない日は2週間は確定としない。
          const final = count === null ? date < addDays(today, -14) : isFinal(date);
          return { date, cityCode: place.cityCode, count, final, fetchedAt: now };
        }),
      );
    }),
    eachMonth(weatherDates, async (month) => {
      const rows = await fetchWeather(place, month[0]!, month.at(-1)!, today);
      await db.weather.bulkPut(
        rows
          .filter((row) => month.includes(row.date))
          .map((row) => ({ ...row, place: placeName(place), final: isFinal(row.date), fetchedAt: now })),
      );
    }),
  ]);
  const failed = results.find((result) => result.status === 'rejected');
  if (failed) throw failed.reason;
}

/**
 * 花粉のAPIは1回31日までなので、月ごとにまとめて取る。
 * 新しい月から始め、通信が途切れたら1回だけやり直し、だめでも残りの月は続ける。
 */
async function eachMonth(dates: string[], load: (month: string[]) => Promise<void>): Promise<void> {
  let failure: unknown;
  for (const month of byMonth(dates).reverse()) {
    try {
      await load(month).catch(() => load(month));
    } catch (error) {
      failure = error;
    }
  }
  if (failure) throw failure;
}

function byMonth(sortedDates: string[]): string[][] {
  const months = new Map<string, string[]>();
  for (const date of sortedDates) {
    const key = date.slice(0, 7);
    months.set(key, [...(months.get(key) ?? []), date]);
  }
  return [...months.values()];
}
