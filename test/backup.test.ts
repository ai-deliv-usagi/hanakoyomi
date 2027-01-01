import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { exportBackup, importBackup } from '../src/data/backup';
import { addPhoto, db, saveLog, setPlace } from '../src/data/db';
import { emptyLog } from '../src/data/types';

const date = '2026-03-01';

async function fill() {
  await saveLog({
    ...emptyLog(date),
    pain: 2,
    symptoms: ['鼻'],
    pollenKinds: ['ヒノキ'],
    memo: 'メモ',
  });
  await addPhoto({ date, createdAt: 1, image: new Uint8Array(70_000).fill(7), thumbnail: new Uint8Array([1, 2]) });
  await setPlace({ cityCode: '13101', prefecture: '東京都', city: '千代田区', latitude: 35.69, longitude: 139.75 });
  await db.pollen.put({ date, cityCode: '13101', count: null, final: true, fetchedAt: 1 });
  await db.weather.put({ date, description: '晴れ', maxC: 15, minC: 4, windMps: 3, place: '東京都 新宿区', final: true, fetchedAt: 1 });
}

async function snapshot() {
  return Object.fromEntries(
    await Promise.all(
      db.tables.map(async (table) => [table.name, (await table.toArray()).map(({ id: _, ...row }) => row)] as const),
    ),
  );
}

test('空の端末に、すべての記録を元どおり読み込める', async () => {
  await fill();
  const before = await snapshot();
  const text = await exportBackup();
  await Promise.all(db.tables.map((table) => table.clear()));

  expect(await importBackup(text)).toBe(1);
  expect(await importBackup(text)).toBe(1); // もう一度読み込んでも増えない。
  expect(await snapshot()).toEqual(before);
});

test('同じ日は置き換え、他の日は残す', async () => {
  await fill();
  const text = await exportBackup();
  await saveLog({ ...emptyLog(date), memo: '置き換わる' });
  await saveLog({ ...emptyLog('2026-03-02'), memo: '残る' });
  await importBackup(text);
  expect((await db.logs.get(date))?.memo).toBe('メモ');
  expect((await db.logs.get('2026-03-02'))?.memo).toBe('残る');
});

test('壊れたファイルは断り、何も変更しない', async () => {
  await fill();
  const good = await exportBackup();
  const broken = (edit: (data: any) => void) => {
    const data = JSON.parse(good);
    edit(data);
    return JSON.stringify(data);
  };
  await saveLog({ ...emptyLog(date), memo: '元のまま' });
  const before = await snapshot();
  for (const text of [
    'not json',
    '[]',
    '{"app":"other"}',
    broken((data) => (data.version = 99)),
    broken((data) => (data.logs[0].date = '2026-02-31')),
    broken((data) => (data.logs[0].pain = 4)),
    broken((data) => (data.photos[0].image = '***')),
    broken((data) => delete data.logs[0].memo),
    broken((data) => (data.photos[0].date = '2026-03-09')),
  ]) {
    await expect(importBackup(text)).rejects.toThrow(/バックアップ/);
  }
  expect(await snapshot()).toEqual(before);
});

test('ひとつ前の形式のファイルを、今の4段階にして読み込める', async () => {
  await fill();
  const data = JSON.parse(await exportBackup());
  Object.assign(data, { version: 2, extras: ['サングラス'] });
  Object.assign(data.logs[0], { pain: 5, symptoms: ['鼻水', 'くしゃみ', 'だるさ'], fabrics: ['ウール'], extras: ['サングラス'] });
  await db.logs.clear();
  await importBackup(JSON.stringify(data));
  const log = (await db.logs.get(date))!;
  expect(log).toMatchObject({
    pain: 3,
    symptoms: ['鼻'],
    memo: 'メモ\n症状: 鼻水・くしゃみ・だるさ\n上着: ウール\nサングラス',
  });
  expect(log).not.toHaveProperty('fabrics');
});

test('以前の形式（Flutter版）のファイルを、今の形にして読み込める', async () => {
  const data = JSON.parse(readFileSync('test/flutter-backup.json', 'utf8'));
  Object.assign(data.logs[0], { overallScore: 4, pollenLevel: '多い', clothingTagsJson: '["つるつるした上着","マスク"]' });
  Object.assign(data.logs[0].symptoms[0], { runnyNose: 2, memo: '朝からつらい' });
  data.logs[0].medications = [
    { medicineName: '薬A', takenAt: 0, amount: '1錠', effectScore: 2, sideEffectMemo: '眠気' },
  ];
  expect(await importBackup(JSON.stringify(data))).toBe(1);
  const log = (await db.logs.toArray())[0]!;
  expect(log).toMatchObject({
    pain: 2,
    symptoms: ['鼻'],
    pollenLevel: '多い',
  });
  expect(log.memo).toMatch(/^ブラウザ確認メモ\n朝: 朝からつらい\n薬: \d\d:\d\d 薬A 1錠 効き目2\/5 副作用: 眠気\n症状: 鼻水\n上着: つるつる\n薬を飲んだ・マスク$/);
  expect([...(await db.photos.toArray())[0]!.image.slice(0, 2)]).toEqual([0xff, 0xd8]);
});
