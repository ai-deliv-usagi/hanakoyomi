/** 200×200の枠に描く、つらさの段階ごとの顔。画面とシェア用の画像で共通に使う。 */
// 色だけに頼らず、表情と明るさでも段階が分かるようにする。tone は styles.css の .pain-* と揃える。
export const FACES = [
  { tone: '#ffd75e', ink: '#1d2b38', eyes: 'M54 88q12-16 24 0M122 88q12-16 24 0', mouth: 'M62 120q38 40 76 0', nose: false, tears: false },
  { tone: '#bfe0f2', ink: '#1d2b38', eyes: 'M66 82v10M134 82v10', mouth: 'M74 138h52', nose: false, tears: false },
  { tone: '#6fa9d0', ink: '#14222e', eyes: 'M54 86h24M122 86h24', mouth: 'M70 156q30-22 60 0', nose: true, tears: false },
  {
    tone: '#2f6a98',
    ink: '#fff',
    eyes: 'M54 72l22 11-22 11M146 72l-22 11 22 11',
    mouth: 'M66 156q10-14 20 0t20 0 20 0',
    nose: true,
    tears: true,
  },
] as const;

export const NOSE = 'M100 104c7 11 11 16 11 23a11 11 0 0 1-22 0c0-7 4-12 11-23z';
export const TEARS =
  'M52 100c7 12 11 18 11 26a11 11 0 0 1-22 0c0-8 4-14 11-26zM148 100c7 12 11 18 11 26a11 11 0 0 1-22 0c0-8 4-14 11-26z';
