import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { BlankFace, Face } from '../components/Face';
import { PhotoImport } from '../components/PhotoImport';
import { JpegImage, PhotoStrip } from '../components/Photos';
import { PlacePicker } from '../components/PlacePicker';
import { Swipe } from '../components/Swipe';
import { WeatherGlance } from '../components/Weather';
import { formatDay } from '../data/dates';
import { db, getPlace } from '../data/db';
import { effectivePollen } from '../data/pollen';
import { compareWarmth, mood, seasonDates, SPAN, warmth } from '../data/season';
import { PAIN_LABELS } from '../data/types';
import { useObservations } from '../data/useObservations';
import { dayHref } from '../route';

export function LastYearPage({ today }: { today: string }) {
  const [years, setYears] = useState(1);
  const [offset, setOffset] = useState<number>(0);
  // 取り込んだ写真がこの画面に出ても、結果の知らせを消さない。
  const [imported, setImported] = useState(false);
  const dates = seasonDates(today, years);
  const center = dates[SPAN]!;
  const date = dates[SPAN + offset]!;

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

  const maxes = days.flatMap((item) => item.weather?.maxC ?? []);
  const warm = warmth(maxes);
  const felt = mood(days.flatMap((item) => item.log?.pain ?? []));
  const compared = todayWeather && compareWarmth(todayWeather.maxC, maxes);

  // 服選びの参考になるよう、写真がある日のうち、今日と最高気温がいちばん近い日へ移れるようにする。
  const gap = (item: (typeof days)[number]) =>
    Math.abs(Math.round(item.weather!.maxC) - Math.round(todayWeather!.maxC));
  const comparable = todayWeather ? days.filter((item) => item.weather && item.photos.length > 0) : [];
  const smallest = Math.min(...comparable.map(gap));
  const nearest = comparable.filter((item) => gap(item) === smallest);
  const closest = nearest.some((item) => item.date === date)
    ? undefined
    : (nearest.find((item) => item.date === center) ?? nearest[0]);
  const hasPhotos = days.some((item) => item.photos.length > 0);

  return (
    <>
      <header className="page-header">
        <h1>{ago}の今ごろ</h1>
        <span className="muted">{date.slice(0, 4)}年</span>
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
        <p>
          {warm && <span>{warm}。</span>}
          {felt ? (
            <span>{felt}。</span>
          ) : (
            days.every((item) => !item.log) && <span>この時期の記録はまだありません。</span>
          )}
        </p>
        {compared && <small>{compared}です。</small>}
      </section>
      <div className="week" role="group" aria-label="前後の日">
        {days.map((item, i) => {
          const felt = item.log?.pain ?? null;
          const [first] = item.photos;
          return (
            <button
              key={item.date}
              type="button"
              className={item.date === center ? 'is-center' : undefined}
              aria-pressed={item.date === date}
              aria-label={[
                formatDay(item.date),
                item.date === center && '今日と同じ日',
                felt === null ? '記録なし' : PAIN_LABELS[felt],
                first && '写真あり',
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={() => setOffset(i - SPAN)}
            >
              <span>
                {Number(item.date.slice(5, 7))}/{Number(item.date.slice(8))}
              </span>
              {felt === null ? <BlankFace /> : <Face pain={felt} />}
              {hasPhotos && <i>{first && <JpegImage bytes={first.thumbnail} alt="" />}</i>}
            </button>
          );
        })}
      </div>
      {failed && <p role="alert">花粉と天気を取得できませんでした。</p>}

      <Swipe canTurn={(step) => Math.abs(offset + step) <= SPAN} onTurn={(step) => setOffset((value) => value + step)}>
        <div className={photo ? 'outfit' : 'outfit is-empty'}>
          {photo ? (
            <JpegImage bytes={photo.image} alt={`${formatDay(date)}のコーデ`} />
          ) : (
            <p>{day.log ? 'この日の写真はありません。' : 'この日の記録はありません。'}</p>
          )}
          <p className="outfit-date">
            {formatDay(date)}
            {day.weather && <WeatherGlance weather={day.weather} />}
          </p>
          <div className="outfit-facts">
            <section aria-label="つらさ">
              {pain !== null && <Face pain={pain} />}
              <div>
                <strong>{pain === null ? 'つらさの記録なし' : PAIN_LABELS[pain]}</strong>
                {pain ? <small>{day.log!.symptoms.join('・')}</small> : null}
              </div>
            </section>
            <section aria-label="花粉">
              <div>
                <strong>花粉 {pollen.level ?? 'データなし'}</strong>
                <small>
                  {pollen.kinds.join('・')}
                  {pollen.count !== null && `（実測${pollen.count}個）`}
                </small>
              </div>
            </section>
          </div>
        </div>
      </Swipe>
      {closest && (
        <button type="button" className="text closest" onClick={() => setOffset(days.indexOf(closest) - SPAN)}>
          今日と気温が近い{formatDay(closest.date)}を見る
        </button>
      )}
      {day.photos.length > 1 && <PhotoStrip photos={day.photos} />}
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
