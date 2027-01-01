import Dexie, { type EntityTable } from 'dexie';
import { fromLegacy, type LegacyLog } from './legacy';
import { emptyLog, EXTRAS, type DailyLog, type Photo, type Place, type Pollen, type Weather } from './types';

export class HanakoyomiDb extends Dexie {
  logs!: EntityTable<DailyLog, 'date'>;
  photos!: EntityTable<Photo, 'id'>;
  pollen!: EntityTable<Pollen, 'date'>;
  weather!: EntityTable<Weather, 'date'>;
  /** 自分で追加した「行動など」の選択肢。 */
  extras!: EntityTable<{ label: string }, 'label'>;
  settings!: EntityTable<{ key: 'place'; value: Place }, 'key'>;

  constructor(name = 'hanakoyomi') {
    super(name);
    this.version(1).stores({
      logs: 'date',
      photos: '++id, date',
      weather: 'date',
      customTags: '[type+label], type',
      medicines: 'name, lastUsedAt',
    });
    this.version(2)
      .stores({ pollen: 'date', extras: 'label', settings: 'key' })
      .upgrade(async (tx) => {
        await tx.table('logs').toCollection().modify((value, ref) => {
          ref.value = fromLegacy(value as LegacyLog);
        });
        // 以前の天気は「その時の気温」だったので、消して最高・最低気温を取り直す。
        await tx.table('weather').clear();
        const tags: { label: string }[] = await tx.table('customTags').toArray();
        await tx.table('extras').bulkPut(tags.map(({ label }) => ({ label })));
      });
    this.version(3).stores({ customTags: null, medicines: null });
  }
}

export const db = new HanakoyomiDb();

export async function saveLog(log: DailyLog): Promise<void> {
  await db.logs.put({ ...log, updatedAt: Date.now() });
}

/** 追加したら true。同じ日に同じ撮影日時の写真があれば、重複とみなして false。 */
export async function addPhoto(photo: Omit<Photo, 'id'>): Promise<boolean> {
  return db.transaction('rw', db.logs, db.photos, async () => {
    const sameDay = await db.photos.where('date').equals(photo.date).toArray();
    if (sameDay.some((other) => other.createdAt === photo.createdAt)) return false;
    // 写真だけの日も、カレンダーに出す。
    if (!(await db.logs.get(photo.date))) await db.logs.add(emptyLog(photo.date));
    await db.photos.add(photo);
    return true;
  });
}

export async function deleteDay(date: string): Promise<void> {
  await db.transaction('rw', db.logs, db.photos, async () => {
    await db.logs.delete(date);
    await db.photos.where('date').equals(date).delete();
  });
}

/** 追加したら true。空欄や登録済みなら false。 */
export async function addExtra(label: string): Promise<boolean> {
  const trimmed = label.trim();
  if (!trimmed || (EXTRAS as readonly string[]).includes(trimmed) || (await db.extras.get(trimmed))) return false;
  await db.extras.add({ label: trimmed });
  return true;
}

export const getPlace = async (): Promise<Place | null> => (await db.settings.get('place'))?.value ?? null;

/** 地域を変えても、過去の日に保存済みの花粉と天気はそのまま残す。 */
export async function setPlace(value: Place): Promise<void> {
  await db.transaction('rw', db.settings, db.pollen, db.weather, async () => {
    await db.settings.put({ key: 'place', value });
    // 今日など、まだ確定していない分は新しい地域で取り直す。
    await db.pollen.filter((row) => !row.final).delete();
    await db.weather.filter((row) => !row.final).delete();
  });
}
