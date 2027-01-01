import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Face } from '../components/Face';
import { PhotoImport } from '../components/PhotoImport';
import { JpegImage, PhotoStrip } from '../components/Photos';
import { PlacePicker } from '../components/PlacePicker';
import { addDays, formatDay, yearsBefore } from '../data/dates';
import { db, getPlace } from '../data/db';
import { effectivePollen } from '../data/pollen';
import { PAIN_LABELS } from '../data/types';
import { useObservations } from '../data/useObservations';
import { dayHref } from '../route';

const OFFSETS = [-2, -1, 0, 1, 2] as const;

export function LastYearPage({ today }: { today: string }) {
  const [years, setYears] = useState(1);
  const [offset, setOffset] = useState<number>(0);
  // 取り込んだ写真がこの画面に出ても、結果の知らせを消さない。
  const [imported, setImported] = useState(false);
  const center = yearsBefore(today, years);
  const dates = OFFSETS.map((days) => addDays(center, days));
  const date = addDays(center, offset);

  const saved = useLiveQuery(async () => {
    const [place, oldest, todayWeather, logs, pollen, weather, photos] = await Promise.all([
      getPlace(),
      db.logs.orderBy('date').first(),
      db.weather.get(today),
      db.logs.bulkGet(dates),
      db.pollen.bulkGet(dates),
      db.weather.bulkGet(dates),
      db.photos.where('date').anyOf(dates).toArray(),
    ]);
    return {
      place,
      todayWeather,
      yearCount: oldest ? Number(today.slice(0, 4)) - Number(oldest.date.slice(0, 4)) : 0,
      days: dates.map((day, i) => ({
        date: day,
        log: logs[i],
        pollen: pollen[i],
        weather: weather[i],
        photos: photos.filter((photo) => photo.date === day),
      })),
    };
  }, [center]);
  const { failed } = useObservations([today, ...dates], saved?.place?.cityCode);
  if (!saved) return null;

  const { place, todayWeather, yearCount, days } = saved;
  const day = days.find((item) => item.date === date)!;
  const pollen = effectivePollen(day.log, day.pollen, date, place);
  const [photo] = day.photos;
  const pain = day.log?.pain ?? null;
  const ago = years === 1 ? '去年' : `${years}年前`;

  // 服選びの参考になるよう、今日と最高気温がいちばん近い日を示す。
  const closest =
    todayWeather &&
    days
      .filter((item) => item.weather)
      .sort((a, b) => Math.abs(a.weather!.maxC - todayWeather.maxC) - Math.abs(b.weather!.maxC - todayWeather.maxC))[0];

  return (
    <>
      <header className="page-header">
        <h1>{offset === 0 ? `${ago}の今日` : `${ago}の${formatDay(date)}`}</h1>
        <span className="muted">{date.slice(0, 4)}年</span>
      </header>
      {yearCount > 1 && (
        <div className="chips" role="group" aria-label="年">
          {Array.from({ length: yearCount }, (_, i) => i + 1).map((value) => (
            <button key={value} type="button" className="chip" aria-pressed={years === value} onClick={() => setYears(value)}>
              {Number(today.slice(0, 4)) - value}年
            </button>
          ))}
        </div>
      )}
      <div className="choices" role="group" aria-label="前後の日">
        {days.map((item, i) => (
          <button
            key={item.date}
            type="button"
            className="choice"
            aria-pressed={item.date === date}
            onClick={() => setOffset(OFFSETS[i]!)}
          >
            <strong>
              {Number(item.date.slice(5, 7))}/{Number(item.date.slice(8))}
            </strong>
            {item.weather ? `${Math.round(item.weather.maxC)}℃` : '–'}
            <span className="mark">{item.photos.length > 0 ? '写真' : item.log ? '記録' : ''}</span>
          </button>
        ))}
      </div>
      {todayWeather && (
        <p className="muted">
          今日の最高気温は{Math.round(todayWeather.maxC)}℃
          {closest && `。いちばん近いのは${Number(closest.date.slice(5, 7))}/${Number(closest.date.slice(8))}です`}
        </p>
      )}
      {failed && <p role="alert">花粉と天気を取得できませんでした。</p>}

      {photo ? (
        <figure className="outfit">
          <JpegImage bytes={photo.image} alt={`${formatDay(date)}のコーデ`} />
        </figure>
      ) : (
        <section className="card" aria-label="写真なし">
          <p>{day.log ? 'この日の写真はありません。' : 'この日の記録はありません。'}</p>
        </section>
      )}
      {day.photos.length > 1 && <PhotoStrip photos={day.photos} />}

      <div className="two-columns">
        <section className="stat stat-pain" aria-label="つらさ">
          {pain !== null && <Face pain={pain} />}
          <small>つらさ</small>
          <strong>{pain === null ? '記録なし' : PAIN_LABELS[pain]}</strong>
          {pain ? day.log!.symptoms.join('・') : ''}
        </section>
        <section className="stat stat-pollen" aria-label="花粉">
          <small>花粉{pollen.count !== null && `（実測${pollen.count}個）`}</small>
          <strong>{pollen.level ?? 'データなし'}</strong>
          {pollen.kinds.join('・')}
        </section>
      </div>
      {day.log?.memo && <p className="memo">{day.log.memo}</p>}
      {(imported || days.every((item) => item.photos.length === 0)) && (
        <section className="card" aria-label="写真の取り込み">
          <PhotoImport onStart={() => setImported(true)} />
        </section>
      )}
      {!place && (
        <section className="card" aria-label="地域">
          <p>地域を選ぶと、この日の花粉の量と気温も表示します。</p>
          <PlacePicker />
        </section>
      )}
      <a className="button outlined" href={dayHref(date, today)}>
        {day.log ? 'この日の記録を直す' : 'この日の記録を書く'}
      </a>
    </>
  );
}
