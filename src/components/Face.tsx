import { PAIN_LABELS } from '../data/types';

// 色だけに頼らず、表情と明るさでも段階が分かるようにする。
const FACES = [
  { ink: '#1d2b38', eyes: 'M54 88q12-16 24 0M122 88q12-16 24 0', mouth: 'M62 120q38 40 76 0', nose: false, tears: false },
  { ink: '#1d2b38', eyes: 'M66 82v10M134 82v10', mouth: 'M74 138h52', nose: false, tears: false },
  { ink: '#14222e', eyes: 'M54 86h24M122 86h24', mouth: 'M70 156q30-22 60 0', nose: true, tears: false },
  {
    ink: '#fff',
    eyes: 'M54 72l22 11-22 11M146 72l-22 11 22 11',
    mouth: 'M66 156q10-14 20 0t20 0 20 0',
    nose: true,
    tears: true,
  },
] as const;

/** 未記録の顔。どの段階とも間違えないよう、表情と色を付けない。 */
export function BlankFace() {
  return (
    <svg className="face" viewBox="0 0 200 200" aria-hidden>
      <circle cx="100" cy="100" r="90" fill="#fff" stroke="#7d93a5" strokeWidth="5" strokeDasharray="14 12" />
      <path d="M66 84v8M134 84v8" stroke="#7d93a5" strokeWidth="10" strokeLinecap="round" />
    </svg>
  );
}

/** つらさの段階を表す顔。label を渡さなければ飾りとして扱う。 */
export function Face({ pain, label = false }: { pain: number; label?: boolean }) {
  const face = FACES[pain]!;
  return (
    <svg
      className={`face pain-${pain}`}
      viewBox="0 0 200 200"
      {...(label ? { role: 'img', 'aria-label': PAIN_LABELS[pain] } : { 'aria-hidden': true })}
    >
      <circle cx="100" cy="100" r="92" fill="var(--tone)" />
      <g fill="none" stroke={face.ink} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round">
        <path d={face.eyes} />
        <path d={face.mouth} />
      </g>
      {face.nose && (
        <path
          d="M100 104c7 11 11 16 11 23a11 11 0 0 1-22 0c0-7 4-12 11-23z"
          fill="#fff"
          stroke={face.ink}
          strokeWidth="4"
        />
      )}
      {face.tears && (
        <path
          d="M52 100c7 12 11 18 11 26a11 11 0 0 1-22 0c0-8 4-14 11-26zM148 100c7 12 11 18 11 26a11 11 0 0 1-22 0c0-8 4-14 11-26z"
          fill="#a5d3f2"
        />
      )}
    </svg>
  );
}
