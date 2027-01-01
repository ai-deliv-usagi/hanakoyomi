import { Images } from 'lucide-react';
import { useRef, useState } from 'react';
import { toDateKey } from '../data/dates';
import { readTakenAt } from '../data/exif';
import { attachPhoto } from '../data/photos';

/** 撮影日を読み取り、それぞれの日の記録に写真を加える。 */
export function PhotoImport({ onStart }: { onStart?: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState('');
  const [message, setMessage] = useState('');

  async function run(files: File[]) {
    const count = { added: 0, duplicate: 0, undated: 0, failed: 0 };
    setMessage('');
    // スマホのメモリを使い切らないよう、1枚ずつ処理する。
    for (const [index, file] of files.entries()) {
      setProgress(`取り込み中… ${index + 1}/${files.length}`);
      try {
        const takenAt = await readTakenAt(file);
        if (takenAt === null || takenAt > Date.now()) count.undated++;
        else if (await attachPhoto(toDateKey(new Date(takenAt)), file, takenAt)) count.added++;
        else count.duplicate++;
      } catch {
        count.failed++;
      }
    }
    setProgress('');
    setMessage(
      [
        `${count.added}枚を取り込みました。`,
        count.duplicate > 0 && `${count.duplicate}枚は取り込み済みでした。`,
        count.undated > 0 && `${count.undated}枚は撮影日が分からず、取り込めませんでした。`,
        count.failed > 0 && `${count.failed}枚は保存できませんでした。`,
      ]
        .filter(Boolean)
        .join(''),
    );
  }

  return (
    <div className="field">
      <p className="muted">
        スマホに残っているコーデの写真を選ぶと、撮影日の記録に入ります。その日の花粉と気温も、データがあれば表示します。
      </p>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        aria-label="取り込む写真"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = '';
          if (files.length === 0) return;
          onStart?.();
          void run(files);
        }}
      />
      <button type="button" className="outlined" disabled={progress !== ''} onClick={() => input.current!.click()}>
        <Images aria-hidden />
        {progress || '写真を選ぶ'}
      </button>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
