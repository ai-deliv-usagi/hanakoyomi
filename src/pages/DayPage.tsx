import { useLiveQuery } from 'dexie-react-hooks';
import { Camera, ChevronLeft, ChevronRight, Pencil } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Chips, LevelPicker } from '../components/Choices';
import { Dialog } from '../components/Dialog';
import { Face } from '../components/Face';
import { FacePicker } from '../components/FacePicker';
import { PartPicker } from '../components/PartPicker';
import { JpegImage, PhotoStrip } from '../components/Photos';
import { PlacePicker } from '../components/PlacePicker';
import { addDays, formatDate, yearsBefore } from '../data/dates';
import { db, deleteDay, getPlace, saveLog } from '../data/db';
import { attachPhoto } from '../data/photos';
import { effectivePollen, missingReason } from '../data/pollen';
import { emptyLog, PAIN_LABELS, POLLEN_KINDS, POLLEN_LEVELS, type DailyLog } from '../data/types';
import { useObservations } from '../data/useObservations';
import { dayHref } from '../route';

/** 1日分の入力。日付ごとに key を変えて使い、別の日の入力を持ち越さない。 */
export function DayPage({ date, today }: { date: string; today: string }) {
  const [opened, setOpened] = useState<{ log: DailyLog; previous: number | null }>();
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    db.logs.bulkGet([date, addDays(date, -1)]).then(
      ([saved, before]) => active && setOpened({ log: saved ?? emptyLog(date), previous: before?.pain ?? null }),
      () =>
        active &&
        setError('記録を開けませんでした。プライベートブラウズを使っている場合は、通常の画面で開き直してください。'),
    );
    return () => {
      active = false;
    };
  }, [date]);

  if (error) return <p role="alert">{error}</p>;
  return opened ? <DayForm initial={opened.log} previous={opened.previous} today={today} /> : null;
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
      {photo ? <JpegImage bytes={photo.thumbnail} alt="" /> : log.pain !== null && <Face pain={log.pain} />}
      <span>
        <strong>{log.pain === null ? `${day}の記録` : `${day}は「${PAIN_LABELS[log.pain]}」`}</strong>
        <small>{log.memo || 'コーデと花粉を見る'}</small>
      </span>
      <ChevronRight aria-hidden />
    </a>
  );
}

function DayForm({ initial, previous, today }: { initial: DailyLog; previous: number | null; today: string }) {
  const [log, setLog] = useState(initial);
  const [failed, setFailed] = useState(false);
  const [writing, setWriting] = useState(false);
  const isToday = log.date === today;
  // 続けて操作されても、画面の更新を待たずに最新の内容へ重ねる。
  const latest = useRef(log);
  // なぞる途中で「元気」を通り過ぎただけなら戻せるよう、指を離すまで覚えておく。
  const passing = useRef<string[]>([]);
  const [cleared, setCleared] = useState(false);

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

  /** 「元気」なら症状も消す。画面に出ない症状を残さない。 */
  function changePain(pain: number) {
    const { symptoms } = latest.current;
    if (pain === 0) {
      if (symptoms.length > 0) passing.current = symptoms;
      update({ pain, symptoms: [] });
    } else {
      update({ pain, symptoms: symptoms.length > 0 ? symptoms : passing.current });
      passing.current = [];
    }
    setCleared(passing.current.length > 0);
  }

  async function removeDay() {
    if (!confirm('この日の記録と写真をすべて削除しますか？')) return;
    try {
      await deleteDay(log.date);
      latest.current = emptyLog(log.date);
      setLog(latest.current);
      setFailed(false);
      setWriting(false);
    } catch {
      setFailed(true);
    }
  }

  return (
    <div className={`day-page ${log.pain === null ? '' : `pain-${log.pain}`}`}>
      {isToday && (
        <h1 className="brand">
          はなこよみ<small>花粉症のつらさとコーデの日記</small>
        </h1>
      )}
      <DateBar date={log.date} today={today} />
      <PollenLine log={log} today={today} update={update} />
      {isToday ? (
        <LastYearLink today={today} />
      ) : (
        <a className="to-today" href="#/">
          今日へ
        </a>
      )}
      {failed && <p role="alert">保存できませんでした。もう一度入力するか、ページを開き直してください。</p>}

      <FacePicker
        value={log.pain}
        previous={previous}
        isToday={isToday}
        note={cleared ? '症状を消しました' : undefined}
        onChange={changePain}
        onSettle={() => {
          passing.current = [];
        }}
      />
      {log.pain !== null && log.pain > 0 && (
        <PartPicker selected={log.symptoms} onChange={(symptoms) => update({ symptoms })} />
      )}

      <PhotoField date={log.date} isToday={isToday}>
        <button type="button" className="memo-button" onClick={() => setWriting(true)}>
          <Pencil aria-hidden />
          <span>{log.memo || 'ひとこと'}</span>
        </button>
      </PhotoField>
      {writing && (
        <Dialog title="ひとこと" onClose={() => setWriting(false)}>
          <textarea
            aria-label="ひとこと"
            rows={5}
            placeholder="川沿いを歩いたら急に目がかゆくなった、など"
            value={log.memo}
            onChange={(event) => update({ memo: event.target.value })}
          />
          <div className="actions">
            <button type="button" className="danger" onClick={() => void removeDay()}>
              この日の記録を削除
            </button>
            <button type="button" className="primary" onClick={() => setWriting(false)}>
              閉じて戻る
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

/** 花粉と天気の自動入力。1行だけ見せ、違うときにタップして直す。 */
function PollenLine({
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
  const [editing, setEditing] = useState(false);
  const [manual, setManual] = useState(false);
  const saved = useLiveQuery(
    async () => ({ place: await getPlace(), pollen: await db.pollen.get(date), weather: await db.weather.get(date) }),
    [date],
  );
  // 今日を開いたときに、途中までだった直近の日の値も確定させておく。
  const { failed } = useObservations(
    isToday ? [0, -1, -2, -3, -4, -5, -6].map((offset) => addDays(today, offset)) : [date],
    saved?.place?.cityCode,
  );
  if (!saved) return <div className="pollen-line" />;

  const { place, weather } = saved;
  const pollen = effectivePollen(log, saved.pollen, date, place);
  const edited = log.pollenKinds !== null || log.pollenLevel !== null;
  const reason = missingReason(saved.pollen, date, isToday, failed);
  // 自動の値がない日は理由だけを伝え、手で入れたい人だけが入力欄を開く。
  const showInputs = pollen.count !== null || edited || manual;
  const close = () => {
    setEditing(false);
    setManual(false);
  };
  const summary = [
    pollen.level
      ? `${pollen.kinds.join('・') || '花粉'} ${pollen.level}`
      : log.pollenKinds?.length
        ? log.pollenKinds.join('・')
        : reason,
    weather && `${weather.description} ${Math.round(weather.maxC)}℃/${Math.round(weather.minC)}℃`,
  ]
    .filter(Boolean)
    .join('・');
  return (
    <>
      <button type="button" className="pollen-line" onClick={() => setEditing(true)}>
        {place || edited ? summary : '地域を選ぶと、花粉と天気が自動で入ります'}
        <ChevronRight aria-hidden />
      </button>
      {editing && (
        <Dialog title="花粉と天気" onClose={close}>
          {!place && (
            <div className="notice">
              <p>地域を選ぶと、花粉の量と天気が自動で入ります。</p>
              <PlacePicker onChosen={close} />
            </div>
          )}
          {pollen.count === null && place && (
            <p>{reason === '花粉は観測の時期外' ? '花粉の観測の時期ではありません（例年およそ2〜7月）。' : reason}</p>
          )}
          {showInputs ? (
            <>
              <Chips
                label="花粉の種類"
                options={place?.cityCode.startsWith('01') ? [...POLLEN_KINDS, 'シラカバ'] : POLLEN_KINDS}
                selected={pollen.kinds}
                onChange={(pollenKinds) => update({ pollenKinds })}
              />
              <LevelPicker
                levels={POLLEN_LEVELS}
                value={pollen.level}
                onChange={(pollenLevel) => update({ pollenLevel })}
              />
            </>
          ) : (
            <button type="button" className="text manual" onClick={() => setManual(true)}>
              花粉を自分で入れる（任意）
            </button>
          )}
          {pollen.count !== null && (
            <p className="muted">
              実測 {isToday ? '今日ここまで' : '1日で'}
              {pollen.count}個・種類は時期からの推定
            </p>
          )}
          {weather && (
            <p className="muted">
              {weather.description} 最高{Math.round(weather.maxC)}℃・最低{Math.round(weather.minC)}℃
            </p>
          )}
          <div className="actions">
            {edited && (
              <button type="button" className="text" onClick={() => update({ pollenKinds: null, pollenLevel: null })}>
                自動に戻す
              </button>
            )}
            <button type="button" className="primary" onClick={close}>
              閉じて戻る
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/** 撮る前は大きなボタン、撮ったあとは写真を主役にして、追加とひとこと(children)を脇に置く。 */
function PhotoField({ date, isToday, children }: { date: string; isToday: boolean; children: ReactNode }) {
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
    <div className={photos.length > 0 ? 'photo-field has-photos' : 'photo-field'}>
      {photos.length > 0 && <PhotoStrip photos={photos} deletable />}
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
      <button type="button" className="camera" disabled={busy} onClick={() => input.current!.click()}>
        <Camera aria-hidden />
        {busy ? '保存中…' : photos.length > 0 ? '写真を追加' : isToday ? '今日のコーデを撮る' : 'この日のコーデを選ぶ'}
      </button>
      {children}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
