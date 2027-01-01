import { SYMPTOMS } from '../data/types';

const ICONS: Record<(typeof SYMPTOMS)[number], string> = {
  鼻: 'M13 4c0 5-5 8-5 12a4 4 0 0 0 7 2.5M15 18.5c3 0 3-4 0-4',
  目: 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  のど: 'M8 3v5c0 3-4 4-4 8v5M16 3v5c0 3 4 4 4 8v5M12 11v6M9.5 14h5',
};

export function PartPicker({ selected, onChange }: { selected: string[]; onChange: (selected: string[]) => void }) {
  return (
    <div className="parts" role="group" aria-label="どこがつらい">
      {SYMPTOMS.map((part) => {
        const on = selected.includes(part);
        return (
          <button
            key={part}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? selected.filter((item) => item !== part) : [...selected, part])}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d={ICONS[part]} />
            </svg>
            {part}
          </button>
        );
      })}
    </div>
  );
}
