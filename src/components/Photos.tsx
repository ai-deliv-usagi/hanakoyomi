import { useEffect, useState } from 'react';
import { db } from '../data/db';
import type { Photo } from '../data/types';
import { Dialog } from './Dialog';

export function JpegImage({ bytes, alt }: { bytes: Uint8Array<ArrayBuffer>; alt: string }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const created = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
    setUrl(created);
    return () => URL.revokeObjectURL(created);
  }, [bytes]);
  return url ? <img src={url} alt={alt} /> : null;
}

export function PhotoStrip({ photos, deletable = false }: { photos: Photo[]; deletable?: boolean }) {
  const [opened, setOpened] = useState<Photo | null>(null);
  if (photos.length === 0) return null;
  return (
    <div className="photos">
      {photos.map((photo, index) => (
        <button key={photo.id} type="button" onClick={() => setOpened(photo)}>
          <JpegImage bytes={photo.thumbnail} alt={`写真 ${index + 1}`} />
        </button>
      ))}
      {opened && (
        <Dialog title="写真" onClose={() => setOpened(null)}>
          <div className="photo-full">
            <JpegImage bytes={opened.image} alt="拡大した写真" />
          </div>
          {deletable && (
            <div className="actions">
              <button
                type="button"
                className="danger"
                onClick={() => {
                  if (!confirm('この写真を削除しますか？')) return;
                  void db.photos.delete(opened.id);
                  setOpened(null);
                }}
              >
                削除
              </button>
            </div>
          )}
        </Dialog>
      )}
    </div>
  );
}
