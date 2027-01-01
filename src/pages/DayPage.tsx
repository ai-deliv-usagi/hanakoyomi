import { useLiveQuery } from 'dexie-react-hooks';
import { Camera, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Chips, LevelPicker, PainPicker } from '../components/Choices';
import { JpegImage, PhotoStrip } from '../components/Photos';
import { PlacePicker } from '../components/PlacePicker';
import { addDays, formatDate, yearsBefore } from '../data/dates';
import { db, deleteDay, getPlace, saveLog } from '../data/db';
import { attachPhoto } from '../data/photos';
import { effectivePollen } from '../data/pollen';
import {
  emptyLog,
  EXTRAS,
  FABRICS,
  PAIN_LABELS,
  POLLEN_KINDS,
  POLLEN_LEVELS,
  SYMPTOMS,
  type DailyLog,
} from '../data/types';
import { useObservations } from '../data/useObservations';
import { dayHref } from '../route';

/** 1日分の入力。日付ごとに key を変えて使い、別の日の入力を持ち越さない。 */
export function DayPage({ date, today }: { date: string; today: string }) {
  const [log, setLog] = useState<DailyLog>();
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    db.logs.get(date).then(
      (saved) => active && setLog(saved ?? emptyLog(date)),
      () =>
        active &&
        setError('記録を開けませんでした。プライベートブラウズを使っている場合は、通常の画面で開き直してください。'),
    );
    return () => {
      active = false;
    };
  }, [date]);

  return (
    <>
      <header className="page-header">
        <h1>はなこよみ</h1>
        {date !== today && <a href="#/">今日へ</a>}
      </header>
      <DateBar date={date} today={today} />
      {error && <p role="alert">{error}</p>}
      {date === today && <LastYearLink today={today} />}
      {log && <DayForm log={log} setLog={setLog} today={today} />}
    </>
  );
}

function DateBar({ date, today }: { date: string; today: string }) {
  return (
    <div className="date-bar">
      <a className="button icon" aria-label="前の日" href={dayHref(addDays(date, -1), today)}>
        <ChevronLeft aria-hidden />
      </a>
      <label>
        {date === today && '今日 '}
        {formatDate(date)}
        <input
          type="date"
          aria-label="日付を選ぶ"
          value={date}
          max={today}
          required
          onClick={(event) => event.currentTarget.showPicker?.()}
          onChange={(event) => {
            if (event.target.value && event.target.validity.valid) {
              window.location.hash = dayHref(event.target.value, today);
            }
          }}
        />
      </label>
      {date === today ? (
        <span className="button icon" />
      ) : (
        <a className="button icon" aria-label="次の日" href={dayHref(addDays(date, 1), today)}>
          <ChevronRight aria-hidden />
        </a>
      )}
    </div>
  );
}

/** 去年の同じ日。記録がなければ、前後2日で近い日を出す。 */
function LastYearLink({ today }: { today: string }) {
  const found = useLiveQuery(async () => {
    const center = yearsBefore(today, 1);
    for (const offset of [0, -1, 1, -2, 2]) {
      const date = addDays(center, offset);
      const log = await db.logs.get(date);
      if (log) return { log, offset, photo: await db.photos.where('date').equals(date).first() };
    }
    return null;
  }, [today]);
  if (!found) return null;

  const { log, offset, photo } = found;
  const day = offset === 0 ? '去年の今日' : `去年の${Number(log.date.slice(5, 7))}/${Number(log.date.slice(8))}`;
  return (
    <a className="last-year-link" href="#/last-year">
      {photo && <JpegImage bytes={photo.thumbnail} alt="" />}
      <span>
        <strong>{log.pain === null ? `${day}の記録` : `${day}は「${PAIN_LABELS[log.pain]}」`}</strong>
        <small>{log.memo || log.fabrics.join('・') || 'コーデと花粉を見る'}</small>
      </span>
      <ChevronRight aria-hidden />
    </a>
  );
}

function DayForm({ log, setLog, today }: { log: DailyLog; setLog: (log: DailyLog) => void; today: string }) {
  const [failed, setFailed] = useState(false);
  const customExtras = useLiveQuery(() => db.extras.toArray()) ?? [];
  const isToday = log.date === today;
  // 続けて操作されても、画面の更新を待たずに最新の内容へ重ねる。
  const latest = useRef(log);

  function update(patch: Partial<DailyLog>) {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setLog(next);
    // IndexedDBは呼び出した順に書き込むので、古い内容で上書きされない。
    saveLog(next).then(
      () => setFailed(false),
      () => setFailed(true),
    );
  }

  async function removeDay() {
    if (!confirm('この日の記録と写真をすべて削除しますか？')) return;
    try {
      await deleteDay(log.date);
      latest.current = emptyLog(log.date);
      setLog(latest.current);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  const done = log.pain !== null;
  const details = log.extras.length + (log.memo ? 1 : 0);
  return (
    <>
      <section className="card" aria-label="つらさと症状">
        <h2>どのくらいつらい？</h2>
        <PainPicker value={log.pain} onChange={(pain) => update({ pain })} />
        {log.pain !== null && log.pain > 0 && (
          <Chips label="症状" options={SYMPTOMS} selected={log.symptoms} onChange={(symptoms) => update({ symptoms })} />
        )}
        <p className={`done ${done && !failed ? 'is-done' : ''}`} role="status">
          {failed
            ? '⚠ 保存できませんでした。もう一度入力するか、ページを開き直してください。'
            : done
              ? `${isToday ? '今日' : 'この日'}の記録は完了です`
              : 'つらさを選べば完了です（自動で保存）'}
        </p>
      </section>

      <PollenSection log={log} today={today} update={update} />

      <section className="card" aria-label="コーデ">
        <h2>{isToday ? '今日のコーデ' : 'この日のコーデ'}</h2>
        <PhotoField date={log.date} />
        <p className="muted">上着の素材</p>
        <Chips label="上着の素材" options={FABRICS} selected={log.fabrics} onChange={(fabrics) => update({ fabrics })} />
      </section>

      <details className="card">
        <summary>
          ひとこと・薬・行動
          {details > 0 && <small>{details}件</small>}
        </summary>
        <label>
          ひとこと
          <textarea
            rows={3}
            placeholder="川沿いを歩いたら急に目がかゆくなった、など"
            value={log.memo}
            onChange={(event) => update({ memo: event.target.value })}
          />
        </label>
        <Chips
          label="薬・行動"
          options={[...EXTRAS, ...customExtras.map(({ label }) => label)]}
          selected={log.extras}
          onChange={(extras) => update({ extras })}
        />
        <button type="button" className="danger" onClick={() => void removeDay()}>
          この日の記録を削除
        </button>
      </details>
    </>
  );
}

function PollenSection({
  log,
  today,
  update,
}: {
  log: DailyLog;
  today: string;
  update: (patch: Partial<DailyLog>) => void;
}) {
  const { date } = log;
  const isToday = date === today;
  const saved = useLiveQuery(
    async () => ({ place: await getPlace(), pollen: await db.pollen.get(date), weather: await db.weather.get(date) }),
    [date],
  );
  // 今日を開いたときに、途中までだった直近の日の値も確定させておく。
  const { failed } = useObservations(
    isToday ? [0, -1, -2, -3, -4, -5, -6].map((offset) => addDays(today, offset)) : [date],
    saved?.place?.cityCode,
  );
  if (!saved) return null;

  const { place, weather } = saved;
  const pollen = effectivePollen(log, saved.pollen, date, place);
  const edited = log.pollenKinds !== null || log.pollenLevel !== null;
  return (
    <section className="card" aria-label="花粉">
      <div className="card-title">
        <h2>花粉</h2>
        {weather && (
          <span className="muted">
            {weather.description} {Math.round(weather.maxC)}℃/{Math.round(weather.minC)}℃
          </span>
        )}
      </div>
      {!place && (
        <div className="notice">
          <p>地域を選ぶと、花粉の量と天気が自動で入ります。</p>
          <PlacePicker />
        </div>
      )}
      <Chips
        label="花粉の種類"
        options={place?.cityCode.startsWith('01') ? [...POLLEN_KINDS, 'シラカバ'] : POLLEN_KINDS}
        selected={pollen.kinds}
        onChange={(pollenKinds) => update({ pollenKinds })}
      />
      <LevelPicker levels={POLLEN_LEVELS} value={pollen.level} onChange={(pollenLevel) => update({ pollenLevel })} />
      <div className="card-title">
        <span className="muted">
          {pollen.count !== null
            ? `実測 ${isToday ? '今日ここまで' : '1日で'}${pollen.count}個・種類は時期からの推定`
            : failed
              ? '花粉と天気を取得できませんでした'
              : place
                ? '実測データなし・種類は時期からの推定'
                : ''}
        </span>
        {edited && (
          <button type="button" className="text" onClick={() => update({ pollenKinds: null, pollenLevel: null })}>
            自動に戻す
          </button>
        )}
      </div>
    </section>
  );
}

function PhotoField({ date }: { date: string }) {
  const photos = useLiveQuery(() => db.photos.where('date').equals(date).toArray(), [date]) ?? [];
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function add(files: File[]) {
    setBusy(true);
    setError('');
    try {
      for (const file of files) await attachPhoto(date, file);
    } catch {
      setError('保存できない写真がありました。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PhotoStrip photos={photos} deletable />
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        aria-label="写真ファイル"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = ''; // 同じ写真をもう一度選べるようにする。
          void add(files);
        }}
      />
      <button type="button" className="outlined" disabled={busy} onClick={() => input.current!.click()}>
        <Camera aria-hidden />
        {busy ? '保存中…' : photos.length > 0 ? '写真を追加' : 'コーデの写真を撮る・選ぶ'}
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
