export const SYMPTOMS = ['鼻', '目', 'のど'] as const;

/** つらさの段階。添字が保存される値になる。 */
export const PAIN_LABELS = ['元気', '少しつらい', 'つらい', 'かなりつらい'] as const;

/** 北海道ではこれにシラカバを加える。 */
export const POLLEN_KINDS = ['スギ', 'ヒノキ', 'イネ科', 'ブタクサ'] as const;
export const POLLEN_LEVELS = ['少ない', 'やや多い', '多い', '非常に多い'] as const;

export interface DailyLog {
  /** 端末の現地日付。YYYY-MM-DD */
  date: string;
  /** 未入力は null。「元気」の 0 と区別する。 */
  pain: number | null;
  symptoms: string[];
  /** null は自動（時期と地域からの推定）に任せている状態。 */
  pollenKinds: string[] | null;
  /** null は自動（実測値からの判定）に任せている状態。 */
  pollenLevel: string | null;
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
  /** 取得した地域。「東京都 新宿区」。この項目ができる前の記録にはない。 */
  place?: string;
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

export const placeName = (place: Place): string => `${place.prefecture} ${place.city}`;

export function emptyLog(date: string, now = Date.now()): DailyLog {
  return {
    date,
    pain: null,
    symptoms: [],
    pollenKinds: null,
    pollenLevel: null,
    memo: '',
    createdAt: now,
    updatedAt: now,
  };
}
