import { expect, test } from 'vitest';
import { readTakenAt } from '../src/data/exif';

/** 撮影日時だけを持つ、最小のJPEG。 */
function jpeg(text: string, little: boolean): Blob {
  const tiff = new DataView(new ArrayBuffer(64));
  tiff.setUint16(0, little ? 0x4949 : 0x4d4d);
  tiff.setUint16(2, 42, little);
  tiff.setUint32(4, 8, little);
  const directory = (at: number, tag: number, type: number, count: number, value: number) => {
    tiff.setUint16(at, 1, little);
    tiff.setUint16(at + 2, tag, little);
    tiff.setUint16(at + 4, type, little);
    tiff.setUint32(at + 6, count, little);
    tiff.setUint32(at + 10, value, little);
  };
  directory(8, 0x8769, 4, 1, 26);
  directory(26, 0x9003, 2, 20, 44);
  [...text].forEach((char, i) => tiff.setUint8(44 + i, char.charCodeAt(0)));
  const jfif = [0xff, 0xe0, 0, 4, 0, 0];
  const exif = [0xff, 0xe1, 0, 72, 0x45, 0x78, 0x69, 0x66, 0, 0, ...new Uint8Array(tiff.buffer)];
  return new Blob([new Uint8Array([0xff, 0xd8, ...jfif, ...exif, 0xff, 0xda])]);
}

test.each([true, false])('撮影日時を読み取る (リトルエンディアン: %s)', async (little) => {
  expect(await readTakenAt(jpeg('2026:03:10 08:15:30', little))).toBe(new Date(2026, 2, 10, 8, 15, 30).getTime());
});

test('撮影日時がない、または壊れた画像は null', async () => {
  expect(await readTakenAt(jpeg('0000:00:00 00:00:00', true))).toBeNull();
  expect(await readTakenAt(new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xda])]))).toBeNull();
  expect(await readTakenAt(jpeg('2026:03:10 08:15:30', true).slice(0, 40))).toBeNull();
  expect(await readTakenAt(new Blob(['png']))).toBeNull();
  expect(await readTakenAt(new Blob([]))).toBeNull();
});
