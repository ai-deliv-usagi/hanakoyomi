import { Copy, Download, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { canShareFile, saveFile } from '../data/files';
import { drawMonth, type ShareDay } from '../data/shareImage';
import { Dialog } from './Dialog';

/** 送る画像と文を見せてから、利用者の操作でだけ外へ渡す。写真は選ばれたときだけ入れる。 */
export function ShareDialog({
  title,
  blanks,
  days,
  onClose,
}: {
  title: string;
  blanks: number;
  days: ShareDay[];
  onClose: () => void;
}) {
  const [withPhotos, setWithPhotos] = useState(false);
  const [image, setImage] = useState<{ file: File; url: string }>();
  const [message, setMessage] = useState('');
  // 開いたときの内容で固定し、見本と送る物を必ず一致させる。
  const [content] = useState(() => {
    const url = new URL('./', window.location.href).href; // index.html や # 以降は付けない。
    return { title, blanks, days, url, text: `${title}の顔カレンダー。はなこよみ\n${url}` };
  });

  useEffect(() => {
    let url = '';
    let active = true;
    setImage(undefined);
    drawMonth(
      content.title,
      content.blanks,
      content.days.map(({ pain, photo }) => (withPhotos && photo ? { pain, photo } : { pain })),
      content.url.replace(/^https?:\/\//, ''),
    ).then(
      (blob) => {
        if (!active) return;
        url = URL.createObjectURL(blob);
        setImage({ file: new File([blob], 'hanakoyomi.png', { type: 'image/png' }), url });
      },
      () => active && setMessage('画像を作れませんでした。'),
    );
    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [content, withPhotos]);

  const sharable = image && canShareFile(image.file);
  return (
    <Dialog title="シェア" onClose={onClose}>
      <div className="share-preview">{image && <img src={image.url} alt="シェアする画像" />}</div>
      {content.days.some((day) => day.photo) && (
        <label className="check">
          <input type="checkbox" checked={withPhotos} onChange={(event) => setWithPhotos(event.target.checked)} />
          コーデ写真も入れる
        </label>
      )}
      <p className="memo share-text">{content.text}</p>
      <div className="actions">
        <button
          type="button"
          className="text"
          onClick={() =>
            void navigator.clipboard.writeText(content.text).then(
              () => setMessage('文をコピーしました。'),
              () => setMessage('コピーできませんでした。'),
            )
          }
        >
          <Copy aria-hidden />
          文をコピー
        </button>
        <button
          type="button"
          className="primary"
          disabled={!image}
          onClick={() => void saveFile(image!.file, content.text).catch(() => setMessage('シェアできませんでした。'))}
        >
          {sharable ? <Share2 aria-hidden /> : <Download aria-hidden />}
          {sharable ? 'シェアする' : '画像を保存'}
        </button>
      </div>
      {message && <p role="status">{message}</p>}
    </Dialog>
  );
}
