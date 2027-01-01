import { FACES, NOSE, TEARS } from '../components/faces';
import { PAIN_LABELS } from './types';

export interface ShareDay {
  pain: number | null;
  /** 利用者が選んだときだけ渡す。 */
  photo?: Uint8Array<ArrayBuffer>;
}

const WIDTH = 1080;
const MARGIN = 54;
const CELL = (WIDTH - MARGIN * 2) / 7;
const ROW = 158;
const TOP = 232;
const FONT = "system-ui, -apple-system, 'Hiragino Sans', 'Noto Sans JP', sans-serif";

/** 月の顔カレンダーをPNGにする。blanks は1日の前に空けるマスの数（月曜始まり）。address は画像だけが届いても辿れるよう下に添える。 */
export async function drawMonth(title: string, blanks: number, days: ShareDay[], address: string): Promise<Blob> {
  const canvas = document.createElement('canvas');
  const bottom = TOP + Math.ceil((blanks + days.length) / 7) * ROW;
  canvas.width = WIDTH;
  canvas.height = bottom + 184;
  const context = canvas.getContext('2d')!;
  const text = (value: string, x: number, y: number, style: string, color = '#1d2b38') => {
    context.font = `${style} ${FONT}`;
    context.fillStyle = color;
    context.fillText(value, x, y);
  };

  context.fillStyle = '#eef3f7';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.textAlign = 'center';
  text(title, WIDTH / 2, 110, '700 60px');
  ['月', '火', '水', '木', '金', '土', '日'].forEach((label, i) =>
    text(label, MARGIN + CELL * (i + 0.5), 196, '400 28px', '#43535f'),
  );

  for (const [index, day] of days.entries()) {
    const x = MARGIN + CELL * ((blanks + index) % 7);
    const y = TOP + ROW * Math.floor((blanks + index) / 7);
    const middle = x + CELL / 2;
    if (day.photo) {
      const image = await createImageBitmap(new Blob([day.photo], { type: 'image/jpeg' }));
      const [width, height] = [CELL - 12, ROW - 40];
      const scale = Math.max(width / image.width, height / image.height);
      context.save();
      context.beginPath();
      context.roundRect(x + 6, y, width, height, 16);
      context.clip();
      context.drawImage(
        image,
        x + 6 + (width - image.width * scale) / 2,
        y + (height - image.height * scale) / 2,
        image.width * scale,
        image.height * scale,
      );
      context.restore();
      image.close();
      if (day.pain !== null) drawFace(context, day.pain, x + CELL - 62, y + height - 54, 60);
    } else if (day.pain !== null) {
      drawFace(context, day.pain, middle - 56, y + 3, 112);
    } else {
      context.beginPath();
      context.arc(middle, y + 59, 50, 0, Math.PI * 2);
      context.setLineDash([9, 9]);
      context.lineWidth = 3;
      context.strokeStyle = '#b9c7d3';
      context.stroke();
      context.setLineDash([]);
    }
    text(String(index + 1), middle, y + ROW - 14, '400 24px', '#43535f');
  }

  PAIN_LABELS.forEach((label, pain) => {
    const x = MARGIN + 10 + pain * 240;
    drawFace(context, pain, x, bottom + 12, 44);
    context.textAlign = 'left';
    text(label, x + 54, bottom + 44, '400 27px');
  });
  context.textAlign = 'center';
  text('はなこよみ', WIDTH / 2, bottom + 116, '700 32px');
  text(address, WIDTH / 2, bottom + 154, '400 24px', '#43535f');

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('share image'))), 'image/png'),
  );
}

function drawFace(context: CanvasRenderingContext2D, pain: number, x: number, y: number, size: number) {
  const face = FACES[pain]!;
  context.save();
  context.translate(x, y);
  context.scale(size / 200, size / 200);
  context.fillStyle = face.tone;
  context.beginPath();
  context.arc(100, 100, 92, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = face.ink;
  context.lineCap = context.lineJoin = 'round';
  context.lineWidth = 9;
  context.stroke(new Path2D(face.eyes));
  context.stroke(new Path2D(face.mouth));
  if (face.nose) {
    context.fillStyle = '#fff';
    context.fill(new Path2D(NOSE));
    context.lineWidth = 4;
    context.stroke(new Path2D(NOSE));
  }
  if (face.tears) {
    context.fillStyle = '#a5d3f2';
    context.fill(new Path2D(TEARS));
  }
  context.restore();
}
