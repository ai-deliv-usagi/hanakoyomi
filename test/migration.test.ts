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
    pain: 2,
    symptoms: ['目'],
    pollenKinds: null,
    pollenLevel: null,
    memo: 'メモ\n症状: 目のかゆみ\n上着: ウール\n散歩',
    createdAt: 1,
    updatedAt: 2,
  });
  // 0は未入力のことがあったので、「なし」とは決めつけない。
  expect((await db.logs.get('2026-03-02'))?.pain).toBeNull();
  expect(await db.photos.count()).toBe(1);
  expect(await db.weather.count()).toBe(0);
  await db.delete();
});

test('公開中だったひとつ前の版の記録を、消さずに4段階へ移す', async () => {
  const name = 'migration-v3';
  const old = new Dexie(name);
  old.version(3).stores({
    logs: 'date',
    photos: '++id, date',
    weather: 'date',
    pollen: 'date',
    extras: 'label',
    settings: 'key',
  });
  const log = { symptoms: [], pollenKinds: ['スギ'], pollenLevel: '多い', fabrics: [], extras: [], memo: '', createdAt: 1, updatedAt: 2 };
  await old.table('logs').bulkAdd(
    [0, 1, 2, 3, 4, 5, null].map((pain, i) => ({ ...log, date: `2026-03-0${i + 1}`, pain })),
  );
  await old.table('logs').update('2026-03-06', { symptoms: ['のど', '鼻づまり'], extras: ['マスク'], memo: '風が強い' });
  await old.table('photos').add({ date: '2026-03-01', createdAt: 1, image: new Uint8Array([1]), thumbnail: new Uint8Array([2]) });
  await old.table('settings').add({ key: 'place', value: { cityCode: '13101' } });
  old.close();

  const db = new HanakoyomiDb(name);
  const logs = await db.logs.toArray();
  expect(logs.map(({ pain }) => pain)).toEqual([0, 1, 1, 2, 2, 3, null]);
  expect(logs[0]).toEqual({ date: '2026-03-01', pain: 0, symptoms: [], pollenKinds: ['スギ'], pollenLevel: '多い', memo: '', createdAt: 1, updatedAt: 2 });
  expect(logs[5]).toMatchObject({ symptoms: ['のど', '鼻'], memo: '風が強い\n症状: のど・鼻づまり\nマスク' });
  expect(await db.photos.count()).toBe(1);
  expect(await db.settings.count()).toBe(1);
  await db.delete();
});

test('「元気」と未記録の日に、見えないまま残っていた症状を消す', async () => {
  const name = 'migration-v4';
  const old = new Dexie(name);
  old.version(4).stores({ logs: 'date', photos: '++id, date', weather: 'date', pollen: 'date', settings: 'key' });
  await old.table('logs').bulkAdd([0, null, 1].map((pain, i) => ({ date: `2026-03-0${i + 1}`, pain, symptoms: ['鼻'], memo: 'メモ' })));
  old.close();
  const db = new HanakoyomiDb(name);
  expect((await db.logs.toArray()).map((log) => log.symptoms)).toEqual([[], [], ['鼻']]);
  expect((await db.logs.get('2026-03-01'))?.memo).toBe('メモ');
  await db.delete();
});
