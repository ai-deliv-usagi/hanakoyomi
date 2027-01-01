import { toTime } from './dates';
import { PAINS, SYMPTOMS, type DailyLog } from './types';

/** 朝昼夜と服薬を細かく記録していた、以前の形。 */
export interface LegacyLog {
  date: string;
  overallScore: number;
  pollenLevel: string;
  memo: string;
  tags: { clothing: string[]; countermeasure: string[]; activity: string[] };
  symptoms: LegacySymptom[];
  medications: {
    name: string;
    takenAt: number;
    amount: string;
    effectScore: number | null;
    sideEffectMemo: string;
  }[];
  createdAt: number;
  updatedAt: number;
}

export interface LegacySymptom {
  timeSlot: string;
  overallScore: number;
  sneezing: number;
  runnyNose: number;
  nasalCongestion: number;
  eyeItchiness: number;
  throatDiscomfort: number;
  fatigue: number;
  memo: string;
}

/** SYMPTOMS と同じ並び。 */
export const LEGACY_SYMPTOM_KEYS = [
  'sneezing',
  'runnyNose',
  'nasalCongestion',
  'eyeItchiness',
  'throatDiscomfort',
  'fatigue',
] as const;

const FABRIC_OF_TAG: Record<string, string> = {
  つるつるした上着: 'つるつる',
  'パーカー・ニット': 'ニット',
  'ウール・起毛素材': 'ウール',
};

/** 今の形に収まらない薬名や時間帯のメモは、ひとことの末尾に文章で残す。 */
export function fromLegacy(old: LegacyLog): DailyLog {
  const tags = [...old.tags.clothing, ...old.tags.countermeasure, ...old.tags.activity];
  // 総合が0でも未入力のことがあったので、0のときは時間帯ごとの値を見る。
  const scores = old.symptoms.flatMap((s) => [s.overallScore, ...LEGACY_SYMPTOM_KEYS.map((key) => s[key])]);
  const pain = old.overallScore || Math.max(0, ...scores);
  return {
    date: old.date,
    pain: pain > 0 ? Math.min(pain, PAINS.length - 1) : null,
    symptoms: SYMPTOMS.filter((_, i) => old.symptoms.some((s) => s[LEGACY_SYMPTOM_KEYS[i]!] > 0)),
    pollenKinds: null,
    pollenLevel: old.pollenLevel === '不明' ? null : old.pollenLevel,
    fabrics: [...new Set(tags.flatMap((tag) => FABRIC_OF_TAG[tag] ?? []))],
    extras: [
      ...(old.medications.length > 0 ? ['薬を飲んだ'] : []),
      ...new Set(tags.filter((tag) => !(tag in FABRIC_OF_TAG))),
    ],
    memo: [
      old.memo,
      ...old.symptoms.filter((s) => s.memo).map((s) => `${s.timeSlot}: ${s.memo}`),
      ...old.medications.map((m) => 
        [
          `薬: ${toTime(m.takenAt)} ${m.name}`,
          m.amount,
          m.effectScore === null ? '' : `効き目${m.effectScore}/5`,
          m.sideEffectMemo && `副作用: ${m.sideEffectMemo}`,
        ]
          .filter(Boolean)
          .join(' '),
      ),
    ]
      .filter(Boolean)
      .join('\n'),
    createdAt: old.createdAt,
    updatedAt: old.updatedAt,
  };
}
