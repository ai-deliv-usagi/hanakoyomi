import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { PhotoImport } from '../components/PhotoImport';
import { JpegImage } from '../components/Photos';
import { PlacePicker } from '../components/PlacePicker';
import { formatDay } from '../data/dates';
import { db, getPlace } from '../data/db';
import { effectivePollen } from '../data/pollen';
import { monthNumber, mood, pollenTrend, sameMonth, upcomingMonth, warmth, warmthTrend } from '../data/season';
import { useObservations } from '../data/useObservations';
import { dayHref } from '../route';

/** 最初に見せるコーデの数。 */
const FIRST_LOOKS = 6;

async function loadDays(dates: string[]) {
  const [place, logs, pollen, weather] = await Promise.all([
    getPlace(),
    db.logs.bulkGet(dates),
    db.pollen.bulkGet(dates),
    db.weather.bulkGet(dates),
  ]);
  return dates.map((date, i) => ({
    date,
    pain: logs[i]?.pain ?? null,
    recorded: Boolean(logs[i]),
    level: effectivePollen(logs[i], pollen[i], date, place).level,
    maxC: weather[i]?.maxC ?? null,
    fetched: Boolean(pollen[i] && weather[i]),
  }));
}

const withWarmth = <T extends { maxC: number | null }>(days: T[]) =>
  days.flatMap((day) => (day.maxC === null ? [] : [{ ...day, maxC: day.maxC }]));

/** 何年か前の同じ月のまとめと、今日の気温に近い日のコーデ。 */
export function LastYearPage({ today }: { today: string }) {
  const [years, setYears] = useState(1);
  const [showAll, setShowAll] = useState(false);
  // 取り込んだ写真がこの画面に出ても、結果の知らせを消さない。
  const [imported, setImported] = useState(false);
  const dates = sameMonth(today, years);
  const nextDates = upcomingMonth(today, years);

  const place = useLiveQuery(getPlace);
  const { failed, settled } = useObservations([today, ...dates, ...nextDates], place?.cityCode);
  const saved = useLiveQuery(async () => {
    const [oldest, todayWeather, days, nextDays, photos] = await Promise.all([
      db.logs.orderBy('date').first(),
      db.weather.get(today),
      loadDays(dates),
      loadDays(nextDates),
      db.photos.where('date').anyOf(dates).toArray(),
    ]);
    return {
      // 届いた分から順に出すと数字が後から変わるので、そろうか取得が済むまで待つ。
      complete: settled || (Boolean(todayWeather) && [...days, ...nextDays].every((day) => day.fetched)),
      todayMax: todayWeather ? Math.round(todayWeather.maxC) : null,
      yearCount: oldest ? Number(today.slice(0, 4)) - Number(oldest.date.slice(0, 4)) : 0,
      days,
      nextDays,
      looks: days.flatMap((day) => {
        const photo = photos.find((item) => item.date === day.date);
        return photo ? [{ ...day, photo }] : [];
      }),
    };
  }, [today, years, settled]);
  if (!saved || place === undefined) return null;

  const loading = place !== null && !saved.complete;
  const { todayMax, yearCount, days, nextDays, looks } = saved;
  const month = monthNumber(dates[0]!);
  const felt = mood(days.flatMap((day) => day.pain ?? []));
  const pollen = pollenTrend(days);
  const warm = warmthTrend(withWarmth(days));
  const next = [warmth(withWarmth(nextDays).map((day) => day.maxC)), pollenTrend(nextDays)].filter(Boolean).join('、');

  // 服選びの参考になるよう、今日と最高気温が近い日から並べる。気温が分からなければ日付順。
  const gap = (day: { maxC: number | null }) =>
    todayMax === null ? 0 : day.maxC === null ? Infinity : Math.abs(Math.round(day.maxC) - todayMax);
  const byWarmth = todayMax !== null && looks.some((day) => day.maxC !== null);
  const sorted = byWarmth ? [...looks].sort((a, b) => (gap(a) === gap(b) ? 0 : gap(a) - gap(b))) : looks;

  return (
    <>
      <header className="page-header">
        <h1>
          {years === 1 ? '去年' : `${years}年前`}の{month}月
        </h1>
        <span className="muted">{dates[0]!.slice(0, 4)}年</span>
      </header>
      {yearCount > 1 && (
        <div className="chips" role="group" aria-label="年">
          {Array.from({ length: yearCount }, (_, i) => i + 1).map((value) => (
            <button
              key={value}
              type="button"
              className="chip"
              aria-pressed={years === value}
              onClick={() => setYears(value)}
            >
              {Number(today.slice(0, 4)) - value}年
            </button>
          ))}
        </div>
      )}
      <section className="season" aria-label="まとめ">
        {loading ? (
          <small>読み込み中…</small>
        ) : (
          <>
            {felt ? <p>{felt}。</p> : !days.some((day) => day.recorded) && <p>この月の記録はまだありません。</p>}
            {pollen && <p>{pollen}。</p>}
            {warm && <p>{warm}。</p>}
            {next && (
              <small>
                {monthNumber(nextDates[0]!)}月{next.startsWith('花粉は') ? 'の' : 'は、'}
                {next}。
              </small>
            )}
          </>
        )}
      </section>
      {failed && <p role="alert">花粉と天気を取得できませんでした。</p>}

      {!loading && sorted.length > 0 && (
        <section className="looks" aria-label="コーデ">
          <h2>{byWarmth ? `今日の最高${todayMax}°に近い日のコーデ` : `${month}月のコーデ`}</h2>
          <ul>
            {sorted.slice(0, showAll ? undefined : FIRST_LOOKS).map(({ date, maxC, photo }) => (
              <li key={date}>
                <a
                  href={dayHref(date, today)}
                  aria-label={`${formatDay(date)}のコーデ${maxC === null ? '' : ` 最高${Math.round(maxC)}度`}`}
                >
                  <JpegImage bytes={photo.thumbnail} alt="" />
                  {maxC !== null && <span>{Math.round(maxC)}°</span>}
                </a>
              </li>
            ))}
          </ul>
          {!showAll && sorted.length > FIRST_LOOKS && (
            <button type="button" className="text" onClick={() => setShowAll(true)}>
              {month}月のコーデをぜんぶ見る
            </button>
          )}
        </section>
      )}
      {(imported || looks.length === 0) && (
        <section className="card" aria-label="写真の取り込み">
          <PhotoImport onStart={() => setImported(true)} />
        </section>
      )}
      {!place && (
        <section className="card" aria-label="地域">
          <p>地域を選ぶと、この月の花粉と気温も表示します。</p>
          <PlacePicker />
        </section>
      )}
    </>
  );
}
