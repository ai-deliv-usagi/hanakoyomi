import { parseDateKey } from './dates';
import { db } from './db';
import { fromLegacy, LEGACY_SYMPTOM_KEYS, simplify, withoutHiddenSymptoms, type LegacySymptom } from './legacy';
import { PAIN_LABELS, type DailyLog, type Photo, type Place, type Pollen, type Weather } from './types';

// 1 は朝昼夜と服薬を細かく記録していた頃の形式（Flutter版を含む）、2 はつらさが6段階で、
// 素材や行動も記録していた頃の形式。どちらも読み込みだけ対応する。
const APP = 'hanakoyomi';
const VERSION = 3;

/** そのまま画面に出せるメッセージを持つ、読み込みの失敗。 */
export class BackupError extends Error {}

interface Backup {
  logs: DailyLog[];
  photos: Omit<Photo, 'id'>[];
  pollen: Pollen[];
  weather: Weather[];
  place: Place | null;
}

const tables = () => [db.logs, db.photos, db.pollen, db.weather, db.settings];

export async function exportBackup(): Promise<string> {
  return db.transaction('r', tables(), async () =>
    JSON.stringify({
      app: APP,
      version: VERSION,
      exportedAt: new Date().toISOString(),
      logs: await db.logs.toArray(),
      photos: (await db.photos.toArray()).map(({ id: _, ...photo }) => ({
        ...photo,
        image: toBase64(photo.image),
        thumbnail: toBase64(photo.thumbnail),
      })),
      pollen: await db.pollen.toArray(),
      weather: await db.weather.toArray(),
      place: (await db.settings.get('place'))?.value ?? null,
    }),
  );
}

/**
 * 読み込んだ日数を返す。同じ日付の記録は置き換え、他の日は残す。
 * 内容をすべて確かめてから書き込むので、失敗したときは何も変わらない。
 */
export async function importBackup(text: string): Promise<number> {
  const data = parseBackup(text);
  await db.transaction('rw', tables(), async () => {
    await db.photos.where('date').anyOf(data.logs.map((log) => log.date)).delete();
    await db.logs.bulkPut(data.logs.map(withoutHiddenSymptoms));
    await db.photos.bulkAdd(data.photos);
    await db.pollen.bulkPut(data.pollen);
    await db.weather.bulkPut(data.weather);
    if (data.place && !(await db.settings.get('place'))) await db.settings.put({ key: 'place', value: data.place });
  });
  return data.logs.length;
}

type Json = Record<string, unknown>;

function parseBackup(text: string): Backup {
  let root: Json;
  try {
    root = object(JSON.parse(text));
  } catch {
    throw new BackupError('バックアップファイルを読み取れませんでした。');
  }
  if (root.app !== APP) throw new BackupError('はなこよみのバックアップファイルではありません。');
  if (root.version !== 1 && root.version !== 2 && root.version !== VERSION) {
    throw new BackupError('このバージョンのバックアップには対応していません。');
  }
  try {
    return root.version === 1 ? parseLegacy(root) : parseCurrent(root, root.version === 2 ? parseDetailedLog : parseLog);
  } catch {
    throw new BackupError('バックアップファイルの内容が壊れています。');
  }
}

function parseCurrent(root: Json, toLog: (row: Json) => DailyLog): Backup {
  const logs = objects(root.logs).map(toLog);
  const dates = new Set(logs.map((log) => log.date));
  return {
    logs,
    photos: objects(root.photos).map((row) => {
      const date = dateKey(row.date);
      return dates.has(date) ? parsePhoto(row, date) : fail();
    }),
    pollen: objects(root.pollen).map((row) => ({
      date: dateKey(row.date),
      cityCode: string(row.cityCode),
      count: nullable(number)(row.count),
      final: boolean(row.final),
      fetchedAt: number(row.fetchedAt),
    })),
    weather: objects(root.weather).map((row) => ({
      date: dateKey(row.date),
      description: string(row.description),
      maxC: number(row.maxC),
      minC: number(row.minC),
      windMps: number(row.windMps),
      ...(row.place !== undefined && { place: string(row.place) }),
      final: boolean(row.final),
      fetchedAt: number(row.fetchedAt),
    })),
    place: nullable((value) => {
      const row = object(value);
      return {
        cityCode: string(row.cityCode),
        prefecture: string(row.prefecture),
        city: string(row.city),
        latitude: number(row.latitude),
        longitude: number(row.longitude),
      };
    })(root.place),
  };
}

function parseLog(row: Json): DailyLog {
  return {
    date: dateKey(row.date),
    pain: nullable(pain)(row.pain),
    symptoms: strings(row.symptoms),
    pollenKinds: nullable(strings)(row.pollenKinds),
    pollenLevel: nullable(string)(row.pollenLevel),
    memo: string(row.memo),
    createdAt: number(row.createdAt),
    updatedAt: number(row.updatedAt),
  };
}

function parseDetailedLog(row: Json): DailyLog {
  return simplify({
    ...parseLog({ ...row, pain: null }),
    pain: nullable(score)(row.pain),
    fabrics: strings(row.fabrics),
    extras: strings(row.extras),
  });
}

function parseLegacy(root: Json): Backup {
  const rows = objects(root.logs);
  return {
    logs: rows.map(parseLegacyLog),
    photos: rows.flatMap((row) => objects(row.photos).map((photo) => parsePhoto(photo, dateKey(row.date)))),
    pollen: [],
    // 以前の天気は「その時の気温」で意味が違うので引き継がず、取り直す。
    weather: [],
    place: null,
  };
}

function parseLegacyLog(row: Json): DailyLog {
  const detailed = fromLegacy({
    date: dateKey(row.date),
    overallScore: score(row.overallScore),
    pollenLevel: string(row.pollenLevel),
    memo: string(row.memo),
    tags: {
      clothing: strings(JSON.parse(string(row.clothingTagsJson))),
      countermeasure: strings(JSON.parse(string(row.countermeasureTagsJson))),
      activity: strings(JSON.parse(string(row.activityTagsJson))),
    },
    symptoms: objects(row.symptoms).map(
      (symptom) =>
        ({
          timeSlot: string(symptom.timeSlot),
          overallScore: score(symptom.overallScore),
          memo: string(symptom.memo),
          ...Object.fromEntries(LEGACY_SYMPTOM_KEYS.map((key) => [key, score(symptom[key])])),
        }) as LegacySymptom,
    ),
    medications: objects(row.medications).map((medication) => ({
      name: string(medication.medicineName),
      takenAt: number(medication.takenAt),
      amount: string(medication.amount),
      effectScore: nullable(score)(medication.effectScore),
      sideEffectMemo: string(medication.sideEffectMemo),
    })),
    createdAt: number(row.createdAt),
    updatedAt: number(row.updatedAt),
  });
  return simplify(detailed);
}

function parsePhoto(row: Json, date: string): Omit<Photo, 'id'> {
  return {
    date,
    createdAt: number(row.createdAt),
    image: fromBase64(string(row.image)),
    thumbnail: fromBase64(string(row.thumbnail)),
  };
}

function fail(): never {
  throw new TypeError('unexpected backup value');
}
const string = (value: unknown) => (typeof value === 'string' ? value : fail());
const number = (value: unknown) => (Number.isFinite(value) ? (value as number) : fail());
const object = (value: unknown) =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Json) : fail();
const array = (value: unknown) => (Array.isArray(value) ? (value as unknown[]) : fail());
const objects = (value: unknown) => array(value).map(object);
const strings = (value: unknown) => array(value).map(string);
const nullable = <T>(parse: (value: unknown) => T) => (value: unknown) => (value === null ? null : parse(value));
const boolean = (value: unknown) => (typeof value === 'boolean' ? value : fail());
const upTo = (max: number) => (value: unknown) => {
  const parsed = number(value);
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= max ? parsed : fail();
};
const pain = upTo(PAIN_LABELS.length - 1);
/** 以前の6段階。 */
const score = upTo(5);
const dateKey = (value: unknown) => {
  const key = string(value);
  return parseDateKey(key) ? key : fail();
};

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  // 引数の数の上限を超えないよう、分けて変換する。
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text), (char) => char.charCodeAt(0));
}
