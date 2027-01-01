import { toTime } from './dates';
import type { DailyLog } from './types';

/** つらさを6段階で、症状や素材も細かく記録していた、ひとつ前の形。 */
export interface DetailedLog extends DailyLog {
  fabrics: string[];
  extras: string[];
}

/** 「元気」と未記録の日は症状を画面に出さないので、見えないまま残さない。 */
export const withoutHiddenSymptoms = (log: DailyLog): DailyLog => (log.pain ? log : { ...log, symptoms: [] });

const PART_OF_SYMPTOM: Record<string, string> = {
  くしゃみ: '鼻',
  鼻水: '鼻',
  鼻づまり: '鼻',
  目のかゆみ: '目',
  のど: 'のど',
};
/** なし・軽い・少し・少し強い・強い・かなり強い を、今の4段階に置き換える。 */
const PAIN_OF_SCORE = [0, 1, 1, 2, 2, 3] as const;

/** 今の形にない細かい症状、上着の素材、薬・行動は、ひとことの末尾に文章で残す。 */
export function simplify({ fabrics, extras, ...log }: DetailedLog): DailyLog {
  return {
    ...log,
    pain: log.pain === null ? null : PAIN_OF_SCORE[log.pain]!,
    symptoms: [...new Set(log.symptoms.flatMap((symptom) => PART_OF_SYMPTOM[symptom] ?? []))],
    memo: [
      log.memo,
      log.symptoms.length > 0 && `症状: ${log.symptoms.join('・')}`,
      fabrics.length > 0 && `上着: ${fabrics.join('・')}`,
      extras.join('・'),
    ]
      .filter(Boolean)
      .join('\n'),
  };
}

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

const LEGACY_SYMPTOMS = ['くしゃみ', '鼻水', '鼻づまり', '目のかゆみ', 'のど', 'だるさ'] as const;
/** LEGACY_SYMPTOMS と同じ並び。 */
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

/** 薬名や時間帯のメモは、ひとことの末尾に文章で残す。 */
export function fromLegacy(old: LegacyLog): DetailedLog {
  const tags = [...old.tags.clothing, ...old.tags.countermeasure, ...old.tags.activity];
  // 総合が0でも未入力のことがあったので、0のときは時間帯ごとの値を見る。
  const scores = old.symptoms.flatMap((s) => [s.overallScore, ...LEGACY_SYMPTOM_KEYS.map((key) => s[key])]);
  const pain = old.overallScore || Math.max(0, ...scores);
  return {
    date: old.date,
    pain: pain > 0 ? pain : null,
    symptoms: LEGACY_SYMPTOMS.filter((_, i) => old.symptoms.some((s) => s[LEGACY_SYMPTOM_KEYS[i]!] > 0)),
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
