import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, ChevronRight, Share2 } from 'lucide-react';
import { useState } from 'react';
import { Face } from '../components/Face';
import { JpegImage } from '../components/Photos';
import { ShareDialog } from '../components/ShareDialog';
import { parseDateKey, toDateKey } from '../data/dates';
import { db, getPlace } from '../data/db';
import { shareText } from '../data/shareText';
import { PAIN_LABELS, type Photo } from '../data/types';
import { dayHref } from '../route';

export function CalendarPage({ today }: { today: string }) {
  const [month, setMonth] = useState(() => {
    const now = parseDateKey(today)!;
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const year = month.getFullYear();
  const dayCount = new Date(year, month.getMonth() + 1, 0).getDate();
  const days = Array.from({ length: dayCount }, (_, i) => toDateKey(new Date(year, month.getMonth(), i + 1)));
  const records = useLiveQuery(async () => {
    const inMonth = [days[0]!, days.at(-1)!, true, true] as const;
    const logs = await db.logs.where('date').between(...inMonth).toArray();
    const thumbnails = new Map<string, Photo['thumbnail']>();
    await db.photos.where('date').between(...inMonth).each((photo) => {
      if (!thumbnails.has(photo.date)) thumbnails.set(photo.date, photo.thumbnail);
    });
    const text = shareText({
      today,
      month: days[0]!,
      log: await db.logs.get(today),
      pollen: await db.pollen.get(today),
      weather: await db.weather.get(today),
      place: await getPlace(),
    });
    return { logs: new Map(logs.map((log) => [log.date, log])), thumbnails, text };
  }, [days[0]]);
  const [sharing, setSharing] = useState(false);
  const title = `${year}年${month.getMonth() + 1}月`;
  const blanks = (month.getDay() + 6) % 7;
  const moveMonth = (offset: number) => setMonth(new Date(year, month.getMonth() + offset, 1));

  return (
    <>
      <header className="page-header">
        <h1>カレンダー</h1>
        <button type="button" className="text" disabled={!records} onClick={() => setSharing(true)}>
          <Share2 aria-hidden />
          シェア
        </button>
      </header>
      <section className="card" aria-label="月の記録">
        <div className="date-bar">
          <button type="button" className="icon" aria-label="前の月" onClick={() => moveMonth(-1)}>
            <ChevronLeft aria-hidden />
          </button>
          <h2>{title}</h2>
          <button
            type="button"
            className="icon"
            aria-label="次の月"
            disabled={days.at(-1)! >= today}
            onClick={() => moveMonth(1)}
          >
            <ChevronRight aria-hidden />
          </button>
        </div>
        <div className="calendar">
          {['月', '火', '水', '木', '金', '土', '日'].map((label) => (
            <span key={label} aria-hidden>
              {label}
            </span>
          ))}
          {days.map((date, index) => {
            const log = records?.logs.get(date);
            const thumbnail = records?.thumbnails.get(date);
            const pain = log?.pain ?? null;
            return (
              <button
                key={date}
                type="button"
                className={`day ${pain === null ? '' : `pain-${pain}`}`}
                style={index === 0 ? { gridColumnStart: blanks + 1 } : undefined}
                disabled={date > today}
                aria-current={date === today ? 'date' : undefined}
                aria-label={[
                  `${month.getMonth() + 1}月${index + 1}日`,
                  pain !== null ? `つらさ ${PAIN_LABELS[pain]}` : log ? 'つらさ未入力' : '記録なし',
                  ...(thumbnail ? ['写真あり'] : []),
                ].join(' ')}
                onClick={() => {
                  window.location.hash = dayHref(date, today);
                }}
              >
                {thumbnail ? <JpegImage bytes={thumbnail} alt="" /> : pain !== null && <Face pain={pain} />}
                <span>{index + 1}</span>
              </button>
            );
          })}
        </div>
        <ul className="legend">
          {PAIN_LABELS.map((label, pain) => (
            <li key={label}>
              <Face pain={pain} />
              {label}
            </li>
          ))}
        </ul>
        <p className="muted">日付を選ぶと、その日の記録を見たり直したりできます。</p>
      </section>
      {sharing && records && (
        <ShareDialog
          title={title}
          blanks={blanks}
          days={days.map((date) => ({
            pain: records.logs.get(date)?.pain ?? null,
            photo: records.thumbnails.get(date),
          }))}
          text={`${records.text}\n${window.location.origin}${window.location.pathname}`}
          onClose={() => setSharing(false)}
        />
      )}
    </>
  );
}
