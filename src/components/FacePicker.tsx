import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useRef, useState, type PointerEvent } from 'react';
import { PAIN_LABELS } from '../data/types';
import { BlankFace, Face } from './Face';
import { useNoFling } from './useNoFling';

/** 1段階にあたる指の移動量。端から端まで1回でなぞれる長さにする。 */
const STEP_PX = 56;
const TAP_SLOP_PX = 10;
const LAST = PAIN_LABELS.length - 1;

/** 顔を左右になぞってつらさを選ぶ。previous は前の日の値で、タップだけで同じ値を記録できる。 */
export function FacePicker({
  value,
  previous,
  isToday,
  onChange,
}: {
  value: number | null;
  previous: number | null;
  isToday: boolean;
  onChange: (pain: number) => void;
}) {
  const shown = value ?? previous;
  // 何も選んでいないときは、真ん中あたりから動かし始める。
  const from = shown ?? 1;
  const drag = useRef<{ x: number; from: number; last: number | null } | null>(null);
  const moved = useRef(false);
  const section = useNoFling<HTMLElement>(moved);
  const [offset, setOffset] = useState<number | null>(null);

  function choose(pain: number) {
    onChange(Math.max(0, Math.min(LAST, pain)));
  }

  function move(event: PointerEvent<HTMLElement>) {
    if (!drag.current) return;
    const dx = event.clientX - drag.current.x;
    if (!moved.current) {
      if (Math.abs(dx) < TAP_SLOP_PX) return;
      moved.current = true;
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
    const steps = Math.round(dx / STEP_PX);
    setOffset(dx - steps * STEP_PX);
    const pain = Math.max(0, Math.min(LAST, drag.current.from + steps));
    if (pain === drag.current.last) return;
    drag.current.last = pain;
    navigator.vibrate?.(8);
    choose(pain);
  }

  function end() {
    drag.current = null;
    setOffset(null);
  }

  return (
    <section
      ref={section}
      className="face-picker"
      aria-label="つらさ"
      onPointerDown={(event) => {
        if (!event.isPrimary) return;
        drag.current = { x: event.clientX, from, last: value };
        moved.current = false;
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <button
        type="button"
        className={`face-button ${value === null && shown !== null ? 'is-unset' : ''}`}
        aria-label={
          shown === null
            ? 'つらさは未記録'
            : value === null
              ? `「${PAIN_LABELS[shown]}」で記録`
              : `つらさ: ${PAIN_LABELS[shown]}`
        }
        style={
          offset === null
            ? undefined
            : { transform: `translateX(${offset}px) rotate(${offset / 4}deg)`, transition: 'none' }
        }
        onClick={(event) => {
          // なぞった直後のクリックは無視する。キーボード操作(detail 0)は常に受け付ける。
          if (value === null && shown !== null && (event.detail === 0 || !moved.current)) choose(shown);
        }}
      >
        {shown === null ? <BlankFace /> : <Face pain={shown} />}
      </button>
      <p role="status">
        <strong>{value === null ? (isToday ? '今日はどう？' : 'この日はどうだった？') : PAIN_LABELS[value]}</strong>
        <small>
          {value !== null
            ? '記録しました'
            : previous === null
              ? '顔を左右になぞって選ぶ'
              : `${isToday ? '昨日' : '前の日'}の「${PAIN_LABELS[previous]}」と同じなら顔をタップ`}
        </small>
      </p>
      <div className="face-steps">
        <button
          type="button"
          className="icon"
          aria-label="楽なほうへ"
          disabled={value === 0}
          onClick={() => choose(from - 1)}
        >
          <ChevronLeft aria-hidden />
        </button>
        {PAIN_LABELS.map((label, pain) => (
          <i key={label} className={pain === value ? 'is-current' : ''} />
        ))}
        <button
          type="button"
          className="icon"
          aria-label="つらいほうへ"
          disabled={value === LAST}
          onClick={() => choose(from + 1)}
        >
          <ChevronRight aria-hidden />
        </button>
      </div>
    </section>
  );
}
