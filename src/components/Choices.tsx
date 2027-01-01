import { PAIN_LABELS, PAINS } from '../data/types';

/** 0〜5から1つ選ぶ。選んだものをもう一度押すと未入力に戻る。 */
export function PainPicker({ value, onChange }: { value: number | null; onChange: (value: number | null) => void }) {
  return (
    <div className="choices" role="group" aria-label="つらさ">
      {PAINS.map((pain) => (
        <button
          key={pain}
          type="button"
          className={`choice score-${pain}`}
          aria-pressed={value === pain}
          onClick={() => onChange(value === pain ? null : pain)}
        >
          <strong>{pain}</strong>
          {PAIN_LABELS[pain]}
        </button>
      ))}
    </div>
  );
}

export function LevelPicker({
  levels,
  value,
  onChange,
}: {
  levels: readonly string[];
  value: string | null;
  onChange: (value: string) => void;
}) {
  return (
    <div className="choices" role="group" aria-label="花粉の量">
      {levels.map((level) => (
        <button key={level} type="button" className="choice" aria-pressed={value === level} onClick={() => onChange(level)}>
          {level}
        </button>
      ))}
    </div>
  );
}

/** いくつでも選べる。options にない選択済みの項目も、外せるように並べる。 */
export function Chips({
  label,
  options,
  selected,
  onChange,
}: {
  label: string;
  options: readonly string[];
  selected: string[];
  onChange: (selected: string[]) => void;
}) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {[...new Set([...options, ...selected])].map((option) => {
        const on = selected.includes(option);
        return (
          <button
            key={option}
            type="button"
            className="chip"
            aria-pressed={on}
            onClick={() => onChange(on ? selected.filter((item) => item !== option) : [...selected, option])}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}
