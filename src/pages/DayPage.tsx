import { useLiveQuery } from 'dexie-react-hooks';
import { Camera, ChevronLeft, ChevronRight, Pencil } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Chips, LevelPicker } from '../components/Choices';
import { Dialog } from '../components/Dialog';
import { FacePicker } from '../components/FacePicker';
import { PartPicker } from '../components/PartPicker';
import { JpegImage, PhotoStrip } from '../components/Photos';
import { PlacePicker } from '../components/PlacePicker';
import { WeatherGlance } from '../components/Weather';
import { addDays, formatDate } from '../data/dates';
import { db, deleteDay, getPlace, saveLog } from '../data/db';
import { attachPhoto } from '../data/photos';
import { effectivePollen, missingReason, type Missing } from '../data/pollen';
import { monthNumber, mood, sameMonth } from '../data/season';
import { placeName, emptyLog, POLLEN_KINDS, POLLEN_LEVELS, type DailyLog } from '../data/types';
import { useObservations } from '../data/useObservations';
import { dayHref } from '../route';

/** 「記録しました」を出しておく時間。 */
const NOTICE_MS = 3000;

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

/** アプリ名と日付の1行。目的の一言は、今日がまだ未記録のときだけ添える。 */
function DayHeader({ date, today, recorded }: { date: string; today: string; recorded: boolean }) {
  return (
    <header className="day-header">
      <h1>
        はなこよみ
        {date === today && !recorded && <small>花粉症のつらさとコーデの日記</small>}
      </h1>
      <div className="date-bar">
        <a className="button icon" aria-label="前の日" href={dayHref(addDays(date, -1), today)}>
          <ChevronLeft aria-hidden />
        </a>
        <label>
          {formatDate(date, today)}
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
        {date !== today && (
          <a className="button icon" aria-label="次の日" href={dayHref(addDays(date, 1), today)}>
            <ChevronRight aria-hidden />
          </a>
        )}
      </div>
    </header>
  );
}

/** 去年の同じ月に記録があれば、そのまとめへ案内する。 */
function LastYearLink({ today }: { today: string }) {
  const month = sameMonth(today, 1);
  const found = useLiveQuery(async () => {
    const logs = await db.logs.where('date').anyOf(month).toArray();
    const photo = await db.photos.where('date').anyOf(month).first();
    return logs.length > 0 ? { photo, mood: mood(logs.flatMap((log) => log.pain ?? [])) } : null;
  }, [today]);
  if (!found) return null;

  return (
    <a className="last-year-link" href="#/last-year">
      {found.photo && <JpegImage bytes={found.photo.thumbnail} alt="" />}
      <span>
        <strong>去年の{monthNumber(today)}月</strong>
        <small>{found.mood ?? 'コーデを見る'}</small>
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
  // 続けて操作したら、最後の操作から数え直して消す。
  const [savedCount, setSavedCount] = useState(0);
  const [noticed, setNoticed] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => setNoticed(savedCount), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [savedCount]);

  function update(patch: Partial<DailyLog>) {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setLog(next);
    setSavedCount((count) => count + 1);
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
      <DayHeader date={log.date} today={today} recorded={log.pain !== null} />
      <Surroundings log={log} today={today} update={update} />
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
        notice={savedCount === noticed || failed ? '' : `記録しました${cleared ? '・症状を消しました' : ''}`}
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

const MISSING_LABEL: Record<Missing, string> = {
  loading: '確認中…',
  failed: '取得できませんでした',
  'off-season': '観測の時期外',
  none: 'データなし',
};

/** 花粉と天気の自動入力。1行ずつ静かに見せ、タップでそれぞれの詳細を開く。 */
function Surroundings({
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
  const [opened, setOpened] = useState<'pollen' | 'weather' | null>(null);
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
  if (!saved) return <div className="surroundings" />;

  const { place, weather } = saved;
  const pollen = effectivePollen(log, saved.pollen, date, place);
  // 地域を変えても過去の日の天気は前の地域のままなので、確かなときだけ今の地域名で補う。
  const weatherPlace =
    weather?.place ??
    (place && (!weather?.final || saved.pollen?.cityCode === place.cityCode) ? placeName(place) : null);
  const edited = log.pollenKinds !== null || log.pollenLevel !== null;
  const reason = missingReason(saved.pollen, date, failed);
  const reasonLabel = reason === 'none' && isToday ? 'まだデータがありません' : MISSING_LABEL[reason];
  // 自動の値がない日は理由だけを伝え、手で入れたい人だけが入力欄を開く。
  const showInputs = pollen.count !== null || edited || manual;
  const close = () => {
    setOpened(null);
    setManual(false);
  };
  return (
    <div className="surroundings">
      <button type="button" className="pollen-line" onClick={() => setOpened('pollen')}>
        <span className="row-label">花粉</span>
        <span className="row-value">
          {pollen.level
            ? `${pollen.kinds.join('・')} ${pollen.level}`
            : log.pollenKinds?.length
              ? log.pollenKinds.join('・')
              : place
                ? reasonLabel
                : '地域を選ぶと自動で表示'}
        </span>
        <ChevronRight aria-hidden />
      </button>
      {place && (
        <button type="button" className="weather-line" onClick={() => setOpened('weather')}>
          <span className="row-label">天気</span>
          <span className="row-value">
            {weather ? <WeatherGlance weather={weather} /> : MISSING_LABEL[failed ? 'failed' : 'loading']}
            {weatherPlace && <small className="place">{weatherPlace}</small>}
          </span>
          <ChevronRight aria-hidden />
        </button>
      )}

      {opened === 'pollen' && (
        <Dialog title="花粉" onClose={close}>
          {!place && (
            <div className="notice">
              <p>地域を選ぶと、花粉の量と天気が自動で入ります。</p>
              <PlacePicker onChosen={close} />
            </div>
          )}
          {pollen.count === null && place && (
            <p>{reason === 'off-season' ? '観測の時期ではありません（例年およそ2〜7月）。' : reasonLabel}</p>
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
      {opened === 'weather' && place && (
        <Dialog title="天気" onClose={close}>
          {weather ? (
            <>
              <WeatherGlance weather={weather} />
              <p className="muted">
                {weatherPlace && `${weatherPlace}・`}風は最大{Math.round(weather.windMps)}m/s
              </p>
            </>
          ) : (
            <p>{MISSING_LABEL[failed ? 'failed' : 'loading']}</p>
          )}
          <div className="actions">
            <a className="button text" href="#/settings">
              地域を変える
            </a>
            <button type="button" className="primary" onClick={close}>
              閉じて戻る
            </button>
          </div>
        </Dialog>
      )}
    </div>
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
