export const SYMPTOMS = ['くしゃみ', '鼻水', '鼻づまり', '目のかゆみ', 'のど', 'だるさ'] as const;

/** 0〜5のつらさ。添字がスコアになる。 */
export const PAIN_LABELS = ['なし', '軽い', '少し', '少し強い', '強い', 'かなり強い'] as const;
export const PAINS = [0, 1, 2, 3, 4, 5] as const;

/** 北海道ではこれにシラカバを加える。 */
export const POLLEN_KINDS = ['スギ', 'ヒノキ', 'イネ科', 'ブタクサ'] as const;
export const POLLEN_LEVELS = ['少ない', 'やや多い', '多い', '非常に多い'] as const;

export const FABRICS = ['つるつる', '綿', 'ニット', 'ウール'] as const;
export const EXTRAS = [
  '薬を飲んだ',
  'マスク',
  '眼鏡',
  '長く外にいた',
  '電車・バス',
  '窓を開けた',
  '外に干した',
  '寝不足',
] as const;

export interface DailyLog {
  /** 端末の現地日付。YYYY-MM-DD */
  date: string;
  /** 未入力は null。「なし」の 0 と区別する。 */
  pain: number | null;
  symptoms: string[];
  /** null は自動（時期と地域からの推定）に任せている状態。 */
  pollenKinds: string[] | null;
  /** null は自動（実測値からの判定）に任せている状態。 */
  pollenLevel: string | null;
  fabrics: string[];
  extras: string[];
  memo: string;
  createdAt: number;
  updatedAt: number;
}

export interface Photo {
  id: number;
  date: string;
  /** 撮影日時。分からなければ追加した日時。 */
  createdAt: number;
  /** どちらもJPEG */
  image: Uint8Array<ArrayBuffer>;
  thumbnail: Uint8Array<ArrayBuffer>;
}

/** 1日分の花粉の実測値。 */
export interface Pollen {
  date: string;
  cityCode: string;
  /** 1日の合計（個/cm²）。データがなければ null。 */
  count: number | null;
  /** 取り直さなくてよい確定値か。 */
  final: boolean;
  fetchedAt: number;
}

export interface Weather {
  date: string;
  description: string;
  maxC: number;
  minC: number;
  windMps: number;
  final: boolean;
  fetchedAt: number;
}

export interface Place {
  cityCode: string;
  prefecture: string;
  city: string;
  latitude: number;
  longitude: number;
}

export function emptyLog(date: string, now = Date.now()): DailyLog {
  return {
    date,
    pain: null,
    symptoms: [],
    pollenKinds: null,
    pollenLevel: null,
    fabrics: [],
    extras: [],
    memo: '',
    createdAt: now,
    updatedAt: now,
  };
}
