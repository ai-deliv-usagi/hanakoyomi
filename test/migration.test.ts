import Dexie from 'dexie';
import { expect, test } from 'vitest';
import { HanakoyomiDb } from '../src/data/db';

test('以前の版で付けた記録と写真を、更新後もそのまま見られる', async () => {
  const name = 'migration-test';
  const old = new Dexie(name);
  old.version(1).stores({
    logs: 'date',
    photos: '++id, date',
    weather: 'date',
    customTags: '[type+label], type',
    medicines: 'name, lastUsedAt',
  });
  const symptom = { sneezing: 0, runnyNose: 0, nasalCongestion: 0, eyeItchiness: 0, throatDiscomfort: 0, fatigue: 0 };
  const log = {
    overallScore: 0,
    pollenLevel: '不明',
    memo: 'メモ',
    tags: { clothing: ['ウール・起毛素材'], countermeasure: [], activity: ['散歩'] },
    symptoms: [{ timeSlot: '朝', overallScore: 0, memo: '', ...symptom, eyeItchiness: 3 }],
    medications: [],
    createdAt: 1,
    updatedAt: 2,
  };
  await old.table('logs').bulkAdd([
    { ...log, date: '2026-03-01' },
    { ...log, date: '2026-03-02', symptoms: [{ timeSlot: '朝', overallScore: 0, memo: '', ...symptom }] },
  ]);
  await old.table('photos').add({ date: '2026-03-01', createdAt: 1, image: new Uint8Array([1]), thumbnail: new Uint8Array([2]) });
  await old.table('weather').add({ date: '2026-03-01', temperatureC: 9 });
  await old.table('customTags').add({ type: 'activity', label: '散歩' });
  old.close();

  const db = new HanakoyomiDb(name);
  expect(await db.logs.get('2026-03-01')).toEqual({
    date: '2026-03-01',
    pain: 3,
    symptoms: ['目のかゆみ'],
    pollenKinds: null,
    pollenLevel: null,
    fabrics: ['ウール'],
    extras: ['散歩'],
    memo: 'メモ',
    createdAt: 1,
    updatedAt: 2,
  });
  // 0は未入力のことがあったので、「なし」とは決めつけない。
  expect((await db.logs.get('2026-03-02'))?.pain).toBeNull();
  expect(await db.photos.count()).toBe(1);
  expect(await db.weather.count()).toBe(0);
  expect(await db.extras.toArray()).toEqual([{ label: '散歩' }]);
  await db.delete();
});
