import { useLiveQuery } from 'dexie-react-hooks';
import { Download, Plus, Upload, X } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { Dialog } from '../components/Dialog';
import { PhotoImport } from '../components/PhotoImport';
import { PlacePicker } from '../components/PlacePicker';
import { BackupError, exportBackup, importBackup } from '../data/backup';
import { toDateKey } from '../data/dates';
import { addExtra, db } from '../data/db';

export function SettingsPage() {
  return (
    <>
      <header className="page-header">
        <h1>設定</h1>
      </header>
      <section className="card" aria-label="地域">
        <h2>地域</h2>
        <p className="muted">花粉の量と天気を、この地域のデータで自動入力します。</p>
        <PlacePicker />
      </section>
      <section className="card" aria-label="去年の写真の取り込み">
        <h2>過去の写真をまとめて取り込む</h2>
        <PhotoImport />
      </section>
      <BackupSection />
      <ExtraSection />
      <section className="card" aria-label="データについて">
        <h2>データについて</h2>
        <p>
          花粉の量: <a href="https://wxtech.weathernews.com/products/data/services/opendata-pollen/">ウェザーニュースのポールンロボ</a>
          で観測されたデータ
        </p>
        <p className="muted">
          花粉の種類を区別しない実測値です。1日の合計が10個未満を「少ない」、30個未満を「やや多い」、50個未満を「多い」、それ以上を「非常に多い」とする目安で分けています。種類は時期と地域からの推定です。
        </p>
        <p>
          天気: <a href="https://open-meteo.com/">Open-Meteo.com</a> (CC BY 4.0)
        </p>
        <p className="muted">送信するのは選んだ市区町村と日付だけです。現在地や記録、写真は送信しません。</p>
      </section>
    </>
  );
}

function BackupSection() {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [exported, setExported] = useState<File | null>(null);

  async function prepare() {
    setBusy(true);
    setMessage('');
    try {
      const name = `hanakoyomi_${toDateKey(new Date()).replaceAll('-', '')}.json`;
      setExported(new File([await exportBackup()], name, { type: 'application/json' }));
    } catch {
      setMessage('書き出せませんでした。');
    } finally {
      setBusy(false);
    }
  }

  async function restore(file: File) {
    if (
      !confirm(
        'バックアップを読み込みますか？\n\n同じ日付の記録は、写真も含めてバックアップの内容に置き換わります。それ以外の日の記録は残ります。',
      )
    ) {
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      setMessage(`${await importBackup(await file.text())}日分の記録を読み込みました。`);
    } catch (error) {
      setMessage(error instanceof BackupError ? error.message : '読み込めませんでした。記録は変更していません。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card" aria-label="バックアップ">
      <h2>バックアップ</h2>
      <p>
        記録はこの端末の中だけに保存されます。ブラウザのデータやアプリを削除すると記録も消えるので、ときどき書き出してください。機種変更のときは、新しい端末で読み込めます。
      </p>
      <button type="button" className="primary" disabled={busy} onClick={() => void prepare()}>
        <Download aria-hidden />
        書き出す
      </button>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        hidden
        aria-label="バックアップファイル"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void restore(file);
        }}
      />
      <button type="button" className="outlined" disabled={busy} onClick={() => input.current!.click()}>
        <Upload aria-hidden />
        読み込む
      </button>
      {message && <p role="status">{message}</p>}
      {exported && (
        // 共有画面はタップ直後にしか開けないため、準備と保存でタップを分けている。
        <Dialog title="バックアップの準備ができました" onClose={() => setExported(null)}>
          <p>
            大きさは約{Math.ceil(exported.size / 1024 / 1024)}
            MBです。体調の記録と写真が含まれるので、保存先に注意してください。
          </p>
          <div className="actions">
            <button
              type="button"
              className="primary"
              onClick={() => {
                void saveFile(exported).catch(() => setMessage('保存できませんでした。'));
                setExported(null);
              }}
            >
              保存する
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}

/** スマホでは共有画面（「ファイルに保存」など）を、それ以外ではダウンロードを使う。 */
async function saveFile(file: File): Promise<void> {
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) throw error;
    }
    return;
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function ExtraSection() {
  const extras = useLiveQuery(() => db.extras.toArray()) ?? [];
  const [label, setLabel] = useState('');
  const [message, setMessage] = useState('');

  async function add(event: FormEvent) {
    event.preventDefault();
    const added = await addExtra(label).catch(() => null);
    if (added) setLabel('');
    setMessage(added === null ? '追加できませんでした。' : added ? '追加しました。' : '空欄か、登録済みです。');
  }

  return (
    <section className="card" aria-label="薬・行動の選択肢">
      <h2>薬・行動の選択肢</h2>
      <p className="muted">外しても、これまでの記録は残ります。</p>
      <form onSubmit={(event) => void add(event)}>
        <label>
          追加する選択肢
          <input value={label} onChange={(event) => setLabel(event.target.value)} />
        </label>
        <button type="submit" className="outlined">
          <Plus aria-hidden />
          追加
        </button>
      </form>
      {message && <p role="status">{message}</p>}
      <div className="chips">
        {extras.map((extra) => (
          <button
            key={extra.label}
            type="button"
            className="chip"
            aria-label={`${extra.label}を選択肢から外す`}
            onClick={() => void db.extras.delete(extra.label)}
          >
            {extra.label}
            <X aria-hidden />
          </button>
        ))}
      </div>
    </section>
  );
}
