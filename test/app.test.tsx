import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { App } from '../src/App';
import { addDays, toDateKey, yearsBefore } from '../src/data/dates';
import { addPhoto, db, saveLog, setPlace } from '../src/data/db';
import { formatSize } from '../src/data/files';
import { missingReason } from '../src/data/pollen';
import { aroundDay, mood, pollenTrend, summarize, warmth } from '../src/data/season';
import * as shareImage from '../src/data/shareImage';
import { emptyLog } from '../src/data/types';

const today = toDateKey(new Date());
const yesterday = addDays(today, -1);
const lastYear = yearsBefore(today, 1);
const face = () => screen.findByRole('region', { name: 'つらさ' });
const status = () => screen.getByRole('status').textContent;
const openMemo = async (user: ReturnType<typeof userEvent.setup>, name: RegExp | string = 'ひとこと') => {
  await user.click(await screen.findByRole('button', { name }));
  return screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'ひとこと' });
};
const swipe = (target: HTMLElement, ...xs: number[]) => {
  const at = (clientX: number) => ({ clientX, clientY: 300, pointerId: 1, isPrimary: true });
  fireEvent.pointerDown(target, at(xs[0]!));
  for (const x of xs.slice(1)) fireEvent.pointerMove(target, at(x));
  fireEvent.pointerUp(target, at(xs.at(-1)!));
  fireEvent.click(target, { detail: 1 });
};

test('顔を左へ払うとつらいほうへ、右へ払うと楽なほうへ進み、開き直しても残る', async () => {
  const user = userEvent.setup();
  const { unmount } = render(<App />);
  await face();
  expect(status()).toContain('今日はどう？');
  expect(screen.queryByRole('button', { name: '鼻' })).toBeNull();

  swipe(screen.getByRole('button', { name: 'つらさは未記録' }), 330, 300, 230, 100);
  expect(status()).toContain('かなりつらい');
  swipe(screen.getByRole('button', { name: /^つらさ: / }), 240, 300);
  expect(status()).toContain('つらい記録しました');
  await user.click(screen.getByRole('button', { name: '鼻' }));
  await waitFor(async () => expect(await db.logs.get(today)).toMatchObject({ pain: 2, symptoms: ['鼻'] }));

  unmount();
  render(<App />);
  await face();
  expect(screen.getByRole('button', { name: 'つらさ: つらい' })).toBeTruthy();
  expect(screen.getByRole('button', { name: '鼻' }).getAttribute('aria-pressed')).toBe('true');
});

test('昨日と同じなら、顔をタップするだけで記録できる', async () => {
  await saveLog({ ...emptyLog(yesterday), pain: 3 });
  render(<App />);
  await face();
  expect(status()).toContain('昨日の「かなりつらい」と同じなら顔をタップ');
  expect((await db.logs.get(today))?.pain).toBeUndefined();
  const button = screen.getByRole('button', { name: '「かなりつらい」で記録' });
  swipe(button, 204, 200);
  await waitFor(async () => expect((await db.logs.get(today))?.pain).toBe(3));
});

test('未記録の顔はどの段階にも見せず、タップしても記録しない', async () => {
  render(<App />);
  await face();
  swipe(screen.getByRole('button', { name: 'つらさは未記録' }), 200, 203);
  expect(status()).toContain('今日はどう？');
  expect(await db.logs.count()).toBe(0);
});

test('地域を選んだら閉じ、花粉がない理由を出して、手入力は任意にする', async () => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) =>
    String(input).includes('weathernews') ? new Response('', { status: 404 }) : Promise.reject(new TypeError('offline')),
  );
  const user = userEvent.setup();
  render(<App />);
  await user.click(await screen.findByRole('button', { name: /地域を選ぶと自動で表示/ }));
  await screen.findByRole('option', { name: '東京都' });
  await user.selectOptions(screen.getByLabelText('都道府県'), '東京都');
  await user.selectOptions(screen.getByLabelText('市区町村'), '新宿区');
  await waitFor(() => expect(screen.queryByRole('dialog', { hidden: true })).toBeNull());

  await user.click(await screen.findByRole('button', { name: /^花粉 ?(観測の時期外|まだデータがありません)/ }));
  expect(screen.queryByRole('button', { name: '非常に多い' })).toBeNull();
  await user.click(screen.getByRole('button', { name: /自分で入れる/ }));
  await user.click(screen.getByRole('button', { name: '非常に多い' }));
  await waitFor(async () => expect((await db.logs.get(today))?.pollenLevel).toBe('非常に多い'));
});

test('花粉が出せない理由を区別する', () => {
  const none = { date: '', cityCode: '13101', count: null, final: false, fetchedAt: 1 };
  expect(missingReason(none, '2027-01-01', false)).toBe('off-season');
  expect(missingReason(none, '2027-03-01', false)).toBe('none');
  expect(missingReason(undefined, '2027-01-01', true)).toBe('failed');
  expect(missingReason(undefined, '2027-01-01', false)).toBe('loading');
});

test('「元気」にすると症状を消して知らせ、つらい側に戻しても復活しない', async () => {
  await saveLog({ ...emptyLog(today), pain: 1, symptoms: ['鼻', '目'] });
  const user = userEvent.setup();
  render(<App />);
  await face();
  await user.click(screen.getByRole('button', { name: '楽なほうへ' }));
  expect(status()).toContain('症状を消しました');
  await waitFor(async () => expect(await db.logs.get(today)).toMatchObject({ pain: 0, symptoms: [] }));
  await user.click(screen.getByRole('button', { name: 'つらいほうへ' }));
  expect(status()).not.toContain('症状を消しました');
  await waitFor(async () => expect(await db.logs.get(today)).toMatchObject({ pain: 1, symptoms: [] }));
});

test('なぞる途中で「元気」を通り過ぎただけなら、症状は残す', async () => {
  await saveLog({ ...emptyLog(today), pain: 1, symptoms: ['鼻'] });
  render(<App />);
  await face();
  const button = screen.getByRole('button', { name: 'つらさ: 少しつらい' });
  swipe(button, 200, 260, 200, 140);
  await waitFor(async () => expect(await db.logs.get(today)).toMatchObject({ pain: 2, symptoms: ['鼻'] }));
  swipe(button, 180, 300);
  swipe(button, 160, 100);
  await waitFor(async () => expect(await db.logs.get(today)).toMatchObject({ pain: 1, symptoms: [] }));
});

test('未記録からの最初の一歩は「少しつらい」か「元気」', async () => {
  const user = userEvent.setup();
  render(<App />);
  await face();
  await user.click(screen.getByRole('button', { name: 'つらいほうへ' }));
  expect(status()).toContain('少しつらい');
  await user.click(screen.getByRole('link', { name: '前の日' }));
  await screen.findByText('この日はどうだった？');
  swipe(screen.getByRole('button', { name: 'つらさは未記録' }), 115, 100);
  expect(status()).toContain('少しつらい');
});

test('「記録しました」は数秒で消える', async () => {
  const user = userEvent.setup();
  render(<App />);
  await face();
  await user.click(screen.getByRole('button', { name: 'つらいほうへ' }));
  expect(status()).toBe('少しつらい記録しました');
  await waitFor(() => expect(status()).toBe('少しつらい'), { timeout: 4000 });
});

test('シェアは見本を見せ、写真は選んだときだけ入れる', async () => {
  await saveLog({ ...emptyLog(today), pain: 1, symptoms: ['鼻'], memo: '秘密のメモ' });
  await addPhoto({ date: today, createdAt: 1, image: new Uint8Array([1]), thumbnail: new Uint8Array([2]) });
  const draw = vi.spyOn(shareImage, 'drawMonth').mockResolvedValue(new Blob(['png']));
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('link', { name: 'カレンダー' }));
  // 記録を読み終えるまでは押せない。
  const share = await screen.findByRole<HTMLButtonElement>('button', { name: 'シェア' });
  await waitFor(() => expect(share.disabled).toBe(false));
  await user.click(share);
  expect(screen.getByRole('dialog', { name: 'シェア' })).toBeTruthy();
  await screen.findByRole('img', { name: 'シェアする画像' });
  const photos = () => draw.mock.calls.at(-1)![2].filter((day) => day.photo).length;
  expect(photos()).toBe(0);
  // 画像も文も、表示している月を指す。URLに index.html や # 以降を付けない。
  const title = `${today.slice(0, 4)}年${Number(today.slice(5, 7))}月`;
  expect(draw.mock.calls.at(-1)![0]).toBe(title);
  expect(draw.mock.calls.at(-1)![3]).toBe(`${window.location.host}/`);
  expect(screen.getByText(/の顔カレンダー/).textContent).toBe(
    `${title}の顔カレンダー。はなこよみ\n${window.location.origin}/`,
  );
  await user.click(screen.getByRole('checkbox', { name: 'コーデ写真も入れる' }));
  await waitFor(() => expect(photos()).toBe(1));
});

test('大きさは実際のファイルに合わせて表す', () => {
  expect([3_900, 999_999, 1_240_000].map(formatSize)).toEqual(['4KB', '1000KB', '1.2MB']);
});

test('払わなくても、矢印のボタンで選べる', async () => {
  const user = userEvent.setup();
  render(<App />);
  await face();
  await user.click(screen.getByRole('button', { name: '楽なほうへ' }));
  await waitFor(async () => expect((await db.logs.get(today))?.pain).toBe(0));
  expect(screen.getByRole<HTMLButtonElement>('button', { name: '楽なほうへ' }).disabled).toBe(true);
  expect(screen.queryByRole('button', { name: '鼻' })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'つらいほうへ' }));
  await waitFor(async () => expect((await db.logs.get(today))?.pain).toBe(1));
});

test('縦のスクロールやわずかな揺れでは、つらさを変えない', async () => {
  await saveLog({ ...emptyLog(today), pain: 1 });
  render(<App />);
  await face();
  swipe(screen.getByRole('button', { name: 'つらさ: 少しつらい' }), 200, 206, 199);
  expect(status()).toContain('少しつらい');
  expect((await db.logs.get(today))?.pain).toBe(1);
});

test('花粉は手で直せて、自動にも戻せる', async () => {
  const user = userEvent.setup();
  await db.pollen.put({ date: today, cityCode: '13101', count: 60, final: false, fetchedAt: Date.now() });
  render(<App />);
  const level = (name: string) => screen.getByRole('button', { name }).getAttribute('aria-pressed');
  await user.click(await screen.findByRole('button', { name: /非常に多い|地域を選ぶと/ }));
  await screen.findByText(/今日ここまで60個/);
  expect(level('非常に多い')).toBe('true');
  await user.click(screen.getByRole('button', { name: '少ない' }));
  await waitFor(async () => expect((await db.logs.get(today))?.pollenLevel).toBe('少ない'));
  expect(level('非常に多い')).toBe('false');
  await user.click(screen.getByRole('button', { name: '自動に戻す' }));
  expect(level('非常に多い')).toBe('true');
});

test('見ただけの日には記録を作らない', async () => {
  const user = userEvent.setup();
  render(<App />);
  await face();
  await user.click(screen.getByRole('link', { name: '前の日' }));
  await screen.findByText('この日はどうだった？');
  expect(await db.logs.count()).toBe(0);
});

test('別の日に移ると、その日の内容だけを表示・編集する', async () => {
  await saveLog({ ...emptyLog(today), memo: '今日のメモ' });
  await saveLog({ ...emptyLog(yesterday), memo: '昨日のメモ' });
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole('button', { name: '今日のメモ' });

  await user.click(screen.getByRole('link', { name: '前の日' }));
  await user.type(await openMemo(user, '昨日のメモ'), 'を修正');
  await user.click(screen.getByRole('button', { name: '閉じて戻る' }));
  await user.click(screen.getByRole('link', { name: '今日へ' }));
  await screen.findByRole('button', { name: '今日のメモ' });

  expect((await db.logs.get(yesterday))?.memo).toBe('昨日のメモを修正');
  expect((await db.logs.get(today))?.memo).toBe('今日のメモ');
});

/** 昨年の今日から何日ずれた日か。 */
const inLastYear = (offset: number) => addDays(lastYear, offset);
const photoOn = (date: string) =>
  addPhoto({ date, createdAt: 1, image: new Uint8Array([1]), thumbnail: new Uint8Array([2]) });

test('昨年の今ごろのまとめを、記録画面から開ける', async () => {
  await saveLog({ ...emptyLog(inLastYear(-7)), pain: 2, memo: '払うだけで落ちた' });
  await saveLog({ ...emptyLog(inLastYear(7)), pain: 2 });
  for (const offset of [-9, -8, 8]) await saveLog({ ...emptyLog(inLastYear(offset)), pain: 0 }); // 幅の外は数えない。
  await photoOn(inLastYear(-7));
  const weather = { description: '晴れ', minC: 4, windMps: 3, final: true, fetchedAt: 1 };
  await db.weather.bulkPut([-8, -7, 7].map((day) => ({ ...weather, date: inLastYear(day), maxC: [1, 8.2, 11.8][[-8, -7, 7].indexOf(day)]! })));
  const user = userEvent.setup();
  render(<App />);
  await user.click(await screen.findByRole('link', { name: /昨年の今ごろ.*つらい日が多めでした/ }));
  expect(await screen.findByRole('heading', { level: 1, name: '昨年の今ごろ' })).toBeTruthy();
  expect(screen.getByRole('region', { name: 'まとめ' }).textContent).toBe('最高8〜12℃くらい。つらい日が多めでした。');

  // 日ごとの詳しい内容は、写真からその日の記録を開いて見る。
  expect(screen.queryByText('払うだけで落ちた')).toBeNull();
  await user.click(screen.getByRole('link', { name: /のコーデ/ }));
  expect(await screen.findByText('払うだけで落ちた')).toBeTruthy();
});

test('過去の日を見ているときは、その日の「昨年の今ごろ」を開く', async () => {
  const date = addDays(today, -20);
  await saveLog({ ...emptyLog(yearsBefore(date, 1)), pain: 3 });
  window.location.hash = `#/day/${date}`;
  const user = userEvent.setup();
  render(<App />);
  await screen.findByText('この日はどうだった？');
  await user.click(screen.getByRole('link', { name: '昨年の今ごろ' }));
  const summary = await screen.findByRole('region', { name: 'まとめ' });
  expect(summary.textContent).toContain('かなりつらい日がありました。');
  expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/^昨年の\d+月\d+日ごろ$/);
  // もう一度押すと、今日に戻る。
  await user.click(screen.getByRole('link', { name: '昨年の今ごろ' }));
  await screen.findByRole('heading', { level: 1, name: '昨年の今ごろ' });
  await waitFor(() => expect(screen.getByRole('region', { name: 'まとめ' }).textContent).toBe('この時期の記録はまだありません。'));
});

test('昨年のまとめは、花粉と天気がそろってから一度に出す', async () => {
  const replies: (() => void)[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(
    () => new Promise((resolve) => replies.push(() => resolve(new Response('', { status: 404 })))),
  );
  await setPlace({ cityCode: '13104', prefecture: '東京都', city: '新宿区', latitude: 35.69, longitude: 139.7 });
  const weather = { description: '晴れ', minC: 4, windMps: 3, final: true, fetchedAt: Date.now() };
  await db.weather.put({ ...weather, date: inLastYear(1), maxC: 9 });
  await photoOn(inLastYear(1));
  window.location.hash = '#/last-year';
  render(<App />);
  const summary = await screen.findByRole('region', { name: 'まとめ' });
  await waitFor(() => expect(replies.length).toBeGreaterThan(0));
  expect(summary.textContent).toBe('読み込み中…');
  expect(screen.queryByRole('region', { name: 'コーデ' })).toBeNull();
  const timer = setInterval(() => replies.splice(0).forEach((reply) => reply()), 5);
  await waitFor(() => expect(summary.textContent).toContain('最高9℃くらい。'));
  clearInterval(timer);
  expect(screen.getByRole('region', { name: 'コーデ' })).toBeTruthy();
});

test('昨年のコーデを、今日の気温に近い順に並べる', async () => {
  const weather = { description: '晴れ', minC: 4, windMps: 3, final: true, fetchedAt: Date.now() };
  await db.weather.put({ ...weather, date: today, maxC: 15 });
  const maxes = [5, 22, 14, 9, 16.6, 30, 15.2];
  for (const [i, maxC] of maxes.entries()) {
    await db.weather.put({ ...weather, date: inLastYear(i - 3), maxC });
    await photoOn(inLastYear(i - 3));
  }
  await photoOn(inLastYear(7)); // 気温が分からない日は最後。
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('link', { name: '昨年の今ごろ' }));
  const looks = await screen.findByRole('region', { name: 'コーデ' });
  expect(within(looks).getByRole('heading').textContent).toBe('今日の最高15°に近い日のコーデ');
  const shown = () =>
    within(looks)
      .getAllByRole('link')
      .map((link) => link.textContent);
  expect(shown()).toEqual(['15°', '14°', '17°', '9°', '22°', '5°']);
  await user.click(screen.getByRole('button', { name: /ぜんぶ見る/ }));
  expect(shown()).toEqual(['15°', '14°', '17°', '9°', '22°', '5°', '30°', '']);
});

test('今ごろは前後1週間で、日付とともに1日ずつ動く', () => {
  const days = aroundDay('2027-01-03', 1);
  expect([days.length, days[0], days.at(-1)]).toEqual([15, '2025-12-27', '2026-01-10']);
  expect(aroundDay('2027-01-04', 1)[0]).toBe('2025-12-28');
  expect(aroundDay('2028-02-29', 1)[7]).toBe('2027-02-28');
});

test('花粉は量と、増えはじめか減りはじめかを言葉で伝える', () => {
  const levels = ['少ない', 'やや多い', '多い', '非常に多い'];
  const pollen = (values: (day: number) => number) =>
    pollenTrend(Array.from({ length: 15 }, (_, i) => ({ level: levels[values(i)] ?? null })))?.closed;
  expect(pollen((day) => (day > 7 ? 2 : 0))).toBe('花粉が増えはじめました');
  expect(pollen((day) => (day > 7 ? 0 : 3))).toBe('花粉が減りはじめました');
  expect(pollen(() => 3)).toBe('花粉は多めでした');
  expect(pollen((day) => (day === 9 ? 3 : 0))).toBe('花粉が多い日もありました');
  expect(pollen(() => 1)).toBe('花粉はやや多めでした');
  expect(pollen(() => 0)).toBe('花粉は少なめでした');
  expect(pollen((day) => (day < 7 ? 9 : 2))).toBe('花粉は多めでした');
  expect(pollen(() => 9)).toBeUndefined();
});

test('まとめは、分かるものだけをつなぐ', () => {
  const day = { maxC: 8, level: '少ない', pain: 1 };
  expect(summarize([day, { ...day, maxC: 12 }])).toEqual(['最高8〜12℃くらい。', '花粉は少なめで、少しつらい日が多めでした。']);
  expect(summarize([{ ...day, pain: null }])).toEqual(['最高8℃くらい。', '花粉は少なめでした。']);
  expect(summarize([{ maxC: null, level: null, pain: null }])).toEqual([]);
});

test('まとめの言葉', () => {
  expect([[], [0], [1, 1, 3], [0, 2], [1, 3]].map(mood)).toEqual([
    null,
    '元気な日がありました',
    '少しつらい日が多めでした',
    '元気な日も、つらい日もありました',
    'つらい日がありました',
  ]);
  expect([[], [10.2], [-1, 3]].map(warmth)).toEqual([null, '最高10℃くらい', '最高-1〜3℃くらい']);
});

test('目的の一言は、今日が未記録のときだけ出す', async () => {
  const user = userEvent.setup();
  render(<App />);
  await face();
  const title = screen.getByRole('heading', { level: 1 });
  expect(title.textContent).toBe('はなこよみ花粉症のつらさとコーデの日記');
  await user.click(screen.getByRole('button', { name: 'つらいほうへ' }));
  expect(title.textContent).toBe('はなこよみ');
  await user.click(screen.getByRole('link', { name: '前の日' }));
  await screen.findByText('この日はどうだった？');
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('はなこよみ');
});

test('花粉と天気は別の行で、それぞれの詳細を開く', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 404 }));
  await setPlace({ cityCode: '13104', prefecture: '東京都', city: '新宿区', latitude: 35.69, longitude: 139.7 });
  await db.pollen.put({ date: today, cityCode: '13104', count: 35, final: false, fetchedAt: Date.now() });
  await db.weather.put({ date: today, description: '霧雨', maxC: 15, minC: 2, windMps: 3, final: false, fetchedAt: Date.now() });
  const user = userEvent.setup();
  render(<App />);
  await user.click(await screen.findByRole('button', { name: /^天気 ?霧雨 ?最高15度、最低2度 ?東京都 新宿区$/ }));
  expect(screen.getByRole('dialog', { name: '天気' }).textContent).toContain('東京都 新宿区');
  await user.click(screen.getByRole('button', { name: '閉じて戻る' }));
  await user.click(screen.getByRole('button', { name: /^花粉.*多い$/ }));
  expect(screen.getByRole('dialog', { name: '花粉' }).textContent).toContain('実測');
});

test('地域を変えても、過去の日には天気を取った地域を出す', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 404 }));
  await setPlace({ cityCode: '27127', prefecture: '大阪府', city: '大阪市北区', latitude: 34.7, longitude: 135.5 });
  const weather = { description: '晴れ', maxC: 15, minC: 2, windMps: 3, final: true, fetchedAt: 1 };
  const [named, unnamed] = [addDays(today, -40), addDays(today, -41)];
  await db.weather.bulkPut([
    { ...weather, date: named, place: '東京都 新宿区' },
    { ...weather, date: unnamed },
  ]);
  for (const date of [named, unnamed]) {
    await db.pollen.put({ date, cityCode: '13104', count: 35, final: true, fetchedAt: 1 });
  }
  window.location.hash = `#/day/${named}`;
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole('button', { name: /^天気.*東京都 新宿区$/ });
  await user.click(screen.getByRole('link', { name: '前の日' }));
  // どの地域か分からない古い記録には、今の地域を付けない。
  await screen.findByRole('button', { name: /^天気.*最低2度$/ });
});

test('昨年の記録がなければ、写真の取り込みを案内する', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('link', { name: '昨年の今ごろ' }));
  expect(await screen.findByText('この時期の記録はまだありません。')).toBeTruthy();
  expect(screen.getByRole('button', { name: '写真を選ぶ' })).toBeTruthy();
});

test('取り込みの結果は、写真が画面に出たあとも読める', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('link', { name: '昨年の今ごろ' }));
  await user.upload(await screen.findByLabelText('取り込む写真'), new File(['x'], 'a.jpg', { type: 'image/jpeg' }));
  await screen.findByText(/1枚は撮影日が分からず/);
  await addPhoto({ date: lastYear, createdAt: 1, image: new Uint8Array([1]), thumbnail: new Uint8Array([2]) });
  await screen.findByRole('link', { name: /のコーデ/ });
  expect(screen.getByText(/1枚は撮影日が分からず/)).toBeTruthy();
});

test('同じ写真を二度取り込んでも増えない', async () => {
  const photo = { date: lastYear, createdAt: 5, image: new Uint8Array([1]), thumbnail: new Uint8Array([2]) };
  expect(await addPhoto(photo)).toBe(true);
  expect(await addPhoto(photo)).toBe(false);
  expect(await db.photos.count()).toBe(1);
});

test('地域を一覧から選べる', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 404 }));
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('link', { name: '設定' }));
  await screen.findByRole('option', { name: '静岡県' });
  await user.selectOptions(screen.getByLabelText('都道府県'), '静岡県');
  await user.selectOptions(screen.getByLabelText('市区町村'), '浜松市中央区');
  await screen.findByText('静岡県 浜松市中央区');
  expect((await db.settings.get('place'))?.value.cityCode).toBe('22138');
});

test('カレンダーから、その日の記録を開ける', async () => {
  const now = new Date();
  const first = toDateKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  await saveLog({ ...emptyLog(first), memo: '先月の記録', pain: 3 });
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('link', { name: 'カレンダー' }));
  await user.click(await screen.findByRole('button', { name: '前の月' }));
  await user.click(await screen.findByRole('button', { name: /月1日 つらさ かなりつらい/ }));
  expect(await screen.findByRole('button', { name: '先月の記録' })).toBeTruthy();
});

test('1日分の記録を削除できる', async () => {
  await saveLog({ ...emptyLog(today), memo: '消す' });
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  const user = userEvent.setup();
  render(<App />);
  await openMemo(user, '消す');
  await user.click(screen.getByRole('button', { name: 'この日の記録を削除' }));
  await screen.findByRole('button', { name: 'ひとこと' });
  expect(await db.logs.count()).toBe(0);
});
