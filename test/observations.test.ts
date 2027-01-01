import { beforeEach, expect, test, vi } from 'vitest';
import { addDays, toDateKey } from '../src/data/dates';
import { db, setPlace } from '../src/data/db';
import { ensureObservations } from '../src/data/observations';
import { loadPlaces, nearestPlace } from '../src/data/places';
import { effectivePollen, estimateKinds, fetchPollen, levelOf } from '../src/data/pollen';
import { emptyLog, type Place } from '../src/data/types';
import { fetchWeather } from '../src/data/weather';

const tokyo: Place = { cityCode: '13101', prefecture: '東京都', city: '千代田区', latitude: 35.69, longitude: 139.75 };
const today = toDateKey(new Date());

/** 実際の応答と同じ形で返す、花粉と天気のAPI。 */
function mockApis() {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = new URL(String(input));
    if (url.pathname === '/opendata/v1/pollen') {
      const key = url.searchParams.get('start')!.replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3');
      return new Response(`citycode,date,pollen\n13101,${key}T00:00:00+09:00,12\n13101,${key}T01:00:00+09:00,-9999\n`);
    }
    const time = [url.searchParams.get('start_date')!];
    return Response.json({
      daily: {
        time,
        weather_code: [0],
        temperature_2m_max: [14.4],
        temperature_2m_min: [1.9],
        wind_speed_10m_max: [5],
      },
    });
  });
}

beforeEach(() => {
  vi.restoreAllMocks();
});

test('1時間ごとの実測値を日ごとに合計し、欠測は除く', async () => {
  const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(
      'citycode,date,pollen\n13101,2026-03-10T00:00:00+09:00,3\n13101,2026-03-10T01:00:00+09:00,-9999\n13101,2026-03-10T02:00:00+09:00,4\n13101,2026-03-11T00:00:00+09:00,-9999\n',
    ),
  );
  expect(await fetchPollen('13101', '2026-03-10', '2026-03-11')).toEqual(new Map([['2026-03-10', 7]]));
  expect(String(fetch.mock.calls[0]![0])).toContain('citycode=13101&start=20260310&end=20260311');
});

test('シーズン外は「データなし」、障害は失敗として扱う', async () => {
  const fetch = vi.spyOn(globalThis, 'fetch');
  fetch.mockResolvedValueOnce(new Response('{"errors":[]}', { status: 404 }));
  expect((await fetchPollen('13101', today, today)).size).toBe(0);
  fetch.mockResolvedValueOnce(new Response('', { status: 500 }));
  await expect(fetchPollen('13101', today, today)).rejects.toThrow();
});

test('天気は、3か月より前なら過去データから取る', async () => {
  const fetch = mockApis();
  await fetchWeather(tokyo, '2026-12-31', '2026-12-31', '2027-01-01');
  await fetchWeather(tokyo, '2026-01-01', '2026-01-01', '2027-01-01');
  expect(fetch.mock.calls.map(([url]) => new URL(String(url)).host)).toEqual([
    'api.open-meteo.com',
    'archive-api.open-meteo.com',
  ]);
});

test('地域を選ぶまで通信せず、確定した日は取り直さない', async () => {
  const fetch = mockApis();
  const old = addDays(today, -30);
  await ensureObservations([old]);
  expect(fetch).not.toHaveBeenCalled();

  await setPlace(tokyo);
  await Promise.all([ensureObservations([old]), ensureObservations([old])]);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(await db.pollen.get(old)).toMatchObject({ count: 12, final: true });
  expect(await db.weather.get(old)).toMatchObject({ maxC: 14.4, description: '快晴', final: true });
});

test('今日の値は途中なので、時間を空けて取り直す', async () => {
  const fetch = mockApis();
  await setPlace(tokyo);
  await ensureObservations([today]);
  await ensureObservations([today]);
  expect(fetch).toHaveBeenCalledTimes(2);
  await db.pollen.update(today, { fetchedAt: Date.now() - 31 * 60_000 });
  await ensureObservations([today]);
  expect(fetch).toHaveBeenCalledTimes(3);
});

test('片方のAPIが失敗しても、もう片方は保存する', async () => {
  const fetch = mockApis();
  await setPlace(tokyo);
  const working = fetch.getMockImplementation()!;
  fetch.mockImplementation(async (input) =>
    String(input).includes('weathernews') ? new Response('', { status: 503 }) : working(input),
  );
  await expect(ensureObservations([today])).rejects.toThrow('pollen');
  expect(await db.weather.count()).toBe(1);
  expect(await db.pollen.count()).toBe(0);
});

test('一度の通信切れはやり直し、古い月が取れなくても今日の分は保存する', async () => {
  const fetch = mockApis();
  await setPlace(tokyo);
  const working = fetch.getMockImplementation()!;
  fetch.mockImplementationOnce(async () => Promise.reject(new TypeError('Failed to fetch')));
  await ensureObservations([today]);
  expect(await db.pollen.count()).toBe(1);
  expect(await db.weather.count()).toBe(1);

  await db.weather.clear();
  const old = addDays(today, -40);
  fetch.mockImplementation(async (input) =>
    String(input).includes(`start_date=${old}`) ? Promise.reject(new TypeError('Failed to fetch')) : working(input),
  );
  await expect(ensureObservations([old, today])).rejects.toThrow('Failed to fetch');
  expect((await db.weather.toArray()).map((row) => row.date)).toEqual([today]);
});

test('種類は時期と地域から推定し、手で直した内容を優先する', () => {
  expect(estimateKinds('2026-03-10', tokyo)).toEqual(['スギ']);
  expect(estimateKinds('2026-04-01', tokyo)).toEqual(['スギ', 'ヒノキ']);
  expect(estimateKinds('2026-05-10', { ...tokyo, cityCode: '01101' })).toEqual(['シラカバ']);
  expect(estimateKinds('2026-12-25', tokyo)).toEqual([]);
  expect([9, 10, 30, 50].map(levelOf)).toEqual(['少ない', 'やや多い', '多い', '非常に多い']);

  const date = '2026-03-10';
  const measured = { date, cityCode: '13101', count: 60, final: true, fetchedAt: 1 };
  expect(effectivePollen(undefined, measured, date, tokyo)).toEqual({ kinds: ['スギ'], level: '非常に多い', count: 60 });
  expect(effectivePollen({ ...emptyLog(date), pollenKinds: [], pollenLevel: '少ない' }, measured, date, tokyo)).toEqual({
    kinds: [],
    level: '少ない',
    count: 60,
  });
});

test('現在地から最寄りの市区町村を選べる', async () => {
  const places = await loadPlaces();
  expect(nearestPlace(places, 35.6938, 139.7034).city).toBe('新宿区');
  expect(nearestPlace(places, 34.71, 137.73).cityCode).toBe('22138');
});
