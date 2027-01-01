import { PAIN_LABELS } from '../data/types';
import { FACES, NOSE, TEARS } from './faces';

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
      <circle cx="100" cy="100" r="92" fill={face.tone} />
      <g fill="none" stroke={face.ink} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round">
        <path d={face.eyes} />
        <path d={face.mouth} />
      </g>
      {face.nose && (
        <path
          d={NOSE}
          fill="#fff"
          stroke={face.ink}
          strokeWidth="4"
        />
      )}
      {face.tears && (
        <path
          d={TEARS}
          fill="#a5d3f2"
        />
      )}
    </svg>
  );
}
