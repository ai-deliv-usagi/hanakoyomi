/** JPEGに記録された撮影日時（現地時刻）。なければ null。 */
export async function readTakenAt(file: Blob): Promise<number | null> {
  // EXIFは先頭の64KB以内の区画に入る。前に別の区画があってもよいよう余裕を持たせる。
  const view = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
  try {
    return parse(view);
  } catch (error) {
    if (error instanceof RangeError) return null; // 途中で切れた、壊れたデータ。
    throw error;
  }
}

function parse(view: DataView): number | null {
  if (view.getUint16(0) !== 0xffd8) return null;
  let offset = 2;
  while (view.getUint8(offset) === 0xff) {
    const marker = view.getUint8(offset + 1);
    if (marker === 0xda) return null; // ここから先は画像本体。
    // 'Exif' のあとにTIFF形式のデータが続く。
    if (marker === 0xe1 && view.getUint32(offset + 4) === 0x45786966) return parseTiff(view, offset + 10);
    offset += 2 + view.getUint16(offset + 2);
  }
  return null;
}

function parseTiff(view: DataView, start: number): number | null {
  const little = view.getUint16(start) === 0x4949;
  const find = (directory: number, tag: number): number | null => {
    const count = view.getUint16(start + directory, little);
    for (let i = 0; i < count; i++) {
      const entry = start + directory + 2 + i * 12;
      if (view.getUint16(entry, little) === tag) return view.getUint32(entry + 8, little);
    }
    return null;
  };
  const exif = find(view.getUint32(start + 4, little), 0x8769);
  const text = exif === null ? null : find(exif, 0x9003); // DateTimeOriginal
  if (text === null) return null;

  const chars = Array.from({ length: 19 }, (_, i) => String.fromCharCode(view.getUint8(start + text + i))).join('');
  const match = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(chars);
  if (!match || match[1] === '0000') return null;
  const [year, month, day, hour, minute, second] = match.slice(1).map(Number) as [
    number, number, number, number, number, number,
  ];
  return new Date(year, month - 1, day, hour, minute, second).getTime();
}
