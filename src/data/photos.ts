import { addPhoto } from './db';

/** 写真を縮小してその日の記録に加える。重複なら false。読めない画像なら例外を投げる。 */
export async function attachPhoto(date: string, file: Blob, takenAt = Date.now()): Promise<boolean> {
  const url = URL.createObjectURL(file);
  try {
    // <img> を通すと、スマホ写真の向きがブラウザ側で補正される。
    const source = new Image();
    source.src = url;
    await source.decode();
    return await addPhoto({
      date,
      createdAt: takenAt,
      image: await toJpeg(source, 1200, 0.78),
      thumbnail: await toJpeg(source, 320, 0.7),
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function toJpeg(source: HTMLImageElement, limit: number, quality: number) {
  const scale = Math.min(1, limit / Math.max(source.naturalWidth, source.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(source.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(source.naturalHeight * scale));
  const context = canvas.getContext('2d')!;
  // JPEGは透明を持てないので、透明部分は白にする。
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
  if (!blob) throw new Error('JPEG conversion failed');
  return new Uint8Array(await blob.arrayBuffer());
}
