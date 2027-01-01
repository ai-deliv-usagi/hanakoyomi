import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { PhotoImport } from '../components/PhotoImport';
import { JpegImage } from '../components/Photos';
import { PlacePicker } from '../components/PlacePicker';
import { formatDay, yearsBefore } from '../data/dates';
import { db, getPlace } from '../data/db';
import { effectivePollen } from '../data/pollen';
import { aroundDay, summarize } from '../data/season';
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

/** 何年か前の今ごろのまとめと、気温が近い日のコーデ。date は記録画面で見ていた日（ふだんは今日）。 */
export function LastYearPage({ date, today }: { date: string; today: string }) {
  const [years, setYears] = useState(1);
  const [showAll, setShowAll] = useState(false);
  // 取り込んだ写真がこの画面に出ても、結果の知らせを消さない。
  const [imported, setImported] = useState(false);
  const dates = aroundDay(date, years);

  const place = useLiveQuery(getPlace);
  const { failed, settled } = useObservations([date, ...dates], place?.cityCode);
  const saved = useLiveQuery(async () => {
    const [oldest, baseWeather, days, photos] = await Promise.all([
      db.logs.orderBy('date').first(),
      db.weather.get(date),
      loadDays(dates),
      db.photos.where('date').anyOf(dates).toArray(),
    ]);
    return {
      // 届いた分から順に出すと数字が後から変わるので、そろうか取得が済むまで待つ。
      complete: settled || (Boolean(baseWeather) && days.every((day) => day.fetched)),
      baseMax: baseWeather ? Math.round(baseWeather.maxC) : null,
      yearCount: oldest ? Number(date.slice(0, 4)) - Number(oldest.date.slice(0, 4)) : 0,
      days,
      looks: days.flatMap((day) => {
        const photo = photos.find((item) => item.date === day.date);
        return photo ? [{ ...day, photo }] : [];
      }),
    };
  }, [date, years, settled]);
  if (!saved || place === undefined) return null;

  const loading = place !== null && !saved.complete;
  const { baseMax, yearCount, days, looks } = saved;

  // 服選びの参考になるよう、その日と最高気温が近い日から並べる。気温が分からなければ日付順。
  const gap = (day: { maxC: number | null }) =>
    baseMax === null ? 0 : day.maxC === null ? Infinity : Math.abs(Math.round(day.maxC) - baseMax);
  const byWarmth = baseMax !== null && looks.some((day) => day.maxC !== null);
  const sorted = byWarmth ? [...looks].sort((a, b) => (gap(a) === gap(b) ? 0 : gap(a) - gap(b))) : looks;

  return (
    <>
      <header className="page-header">
        <h1>
          {years === 1 ? '去年' : `${years}年前`}の{date === today ? '今ごろ' : `${formatDay(date).split('（')[0]}ごろ`}
        </h1>
        <span className="muted">{yearsBefore(date, years).slice(0, 4)}年</span>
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
              {Number(date.slice(0, 4)) - value}年
            </button>
          ))}
        </div>
      )}
      <section className="season" aria-label="まとめ">
        {loading ? (
          <small>読み込み中…</small>
        ) : (
          <>
            <p>
              {summarize(days).map((text) => (
                <span key={text}>{text}</span>
              ))}
            </p>
            {looks.length === 0 && (
              <small>この時期の{days.some((day) => day.recorded) ? 'コーデ写真' : '記録'}はまだありません。</small>
            )}
          </>
        )}
      </section>
      {failed && <p role="alert">花粉と天気を取得できませんでした。</p>}

      {!loading && sorted.length > 0 && (
        <section className="looks" aria-label="コーデ">
          <h2>{byWarmth ? `${date === today ? '今日' : 'この日'}の最高${baseMax}°に近い日のコーデ` : 'コーデ'}</h2>
          <ul>
            {sorted.slice(0, showAll ? undefined : FIRST_LOOKS).map(({ date: day, maxC, photo }) => (
              <li key={day}>
                <a
                  href={dayHref(day, today)}
                  aria-label={`${formatDay(day)}のコーデ${maxC === null ? '' : ` 最高${Math.round(maxC)}度`}`}
                >
                  <JpegImage bytes={photo.thumbnail} alt="" />
                  {maxC !== null && <span>{Math.round(maxC)}°</span>}
                </a>
              </li>
            ))}
          </ul>
          {!showAll && sorted.length > FIRST_LOOKS && (
            <button type="button" className="text" onClick={() => setShowAll(true)}>
              コーデをぜんぶ見る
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
          <p>地域を選ぶと、この時期の花粉と気温も表示します。</p>
          <PlacePicker />
        </section>
      )}
    </>
  );
}
