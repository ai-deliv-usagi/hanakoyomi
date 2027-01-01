import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { App } from '../src/App';
import { addDays, toDateKey, yearsBefore } from '../src/data/dates';
import { addExtra, addPhoto, db, saveLog } from '../src/data/db';
import { emptyLog } from '../src/data/types';

const today = toDateKey(new Date());
const yesterday = addDays(today, -1);
const lastYear = yearsBefore(today, 1);
const memo = () => screen.findByLabelText<HTMLTextAreaElement>('ひとこと');
const pain = (name: RegExp) =>
  within(screen.getByRole('group', { name: 'つらさ' })).getByRole('button', { name });

test('つらさを選ぶだけで完了し、開き直しても残る', async () => {
  const user = userEvent.setup();
  const { unmount } = render(<App />);
  await memo();
  expect(screen.getByRole('status').textContent).toContain('つらさを選べば完了');
  await user.click(pain(/^3/));
  expect(screen.getByRole('status').textContent).toBe('今日の記録は完了です');
  await user.click(screen.getByRole('button', { name: '鼻水' }));
  await user.click(screen.getByRole('button', { name: 'ウール' }));
  await waitFor(async () =>
    expect(await db.logs.get(today)).toMatchObject({ pain: 3, symptoms: ['鼻水'], fabrics: ['ウール'] }),
  );

  unmount();
  render(<App />);
  await memo();
  expect(pain(/^3/).getAttribute('aria-pressed')).toBe('true');
});

test('「なし」と未入力を区別し、押し直すと未入力に戻る', async () => {
  const user = userEvent.setup();
  render(<App />);
  await memo();
  await user.click(pain(/^0/));
  await waitFor(async () => expect((await db.logs.get(today))?.pain).toBe(0));
  expect(screen.queryByRole('button', { name: '鼻水' })).toBeNull();
  await user.click(pain(/^0/));
  await waitFor(async () => expect((await db.logs.get(today))?.pain).toBeNull());
});

test('花粉は手で直せて、自動にも戻せる', async () => {
  const user = userEvent.setup();
  await db.pollen.put({ date: today, cityCode: '13101', count: 60, final: false, fetchedAt: Date.now() });
  render(<App />);
  const level = (name: string) => screen.getByRole('button', { name }).getAttribute('aria-pressed');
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
  await memo();
  await user.click(screen.getByRole('link', { name: '前の日' }));
  await screen.findByText('この日のコーデ');
  expect(await db.logs.count()).toBe(0);
});

test('別の日に移ると、その日の内容だけを表示・編集する', async () => {
  await saveLog({ ...emptyLog(today), memo: '今日のメモ' });
  await saveLog({ ...emptyLog(yesterday), memo: '昨日のメモ' });
  const user = userEvent.setup();
  render(<App />);
  expect((await memo()).value).toBe('今日のメモ');

  await user.click(screen.getByRole('link', { name: '前の日' }));
  await waitFor(async () => expect((await memo()).value).toBe('昨日のメモ'));
  await user.type(await memo(), 'を修正');
  await user.click(screen.getByRole('link', { name: '今日へ' }));
  await waitFor(async () => expect((await memo()).value).toBe('今日のメモ'));

  expect((await db.logs.get(yesterday))?.memo).toBe('昨日のメモを修正');
  expect((await db.logs.get(today))?.memo).toBe('今日のメモ');
});

test('去年の今日のコーデとつらさを、記録画面から開ける', async () => {
  await saveLog({ ...emptyLog(lastYear), pain: 4, symptoms: ['鼻水'], fabrics: ['つるつる'], memo: '払うだけで落ちた' });
  await addPhoto({ date: lastYear, createdAt: 1, image: new Uint8Array([1]), thumbnail: new Uint8Array([2]) });
  await saveLog({ ...emptyLog(addDays(lastYear, 1)), pain: 1, memo: '翌日' });
  await db.pollen.put({ date: lastYear, cityCode: '13101', count: 35, final: true, fetchedAt: 1 });
  const user = userEvent.setup();
  render(<App />);
  await user.click(await screen.findByRole('link', { name: /去年の今日は「強い」/ }));
  expect(await screen.findByRole('img', { name: /のコーデ/ })).toBeTruthy();
  expect(screen.getByRole('region', { name: 'つらさ' }).textContent).toContain('強い鼻水');
  expect(screen.getByRole('region', { name: '花粉' }).textContent).toContain('実測35個');
  expect(screen.getByText('払うだけで落ちた')).toBeTruthy();

  await user.click(within(screen.getByRole('group', { name: '前後の日' })).getAllByRole('button')[3]!);
  expect(await screen.findByText('翌日')).toBeTruthy();
});

test('去年の記録がなければ、写真の取り込みを案内する', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('link', { name: '去年の今日' }));
  expect(await screen.findByText('この日の記録はありません。')).toBeTruthy();
  expect(screen.getByRole('button', { name: '写真を選ぶ' })).toBeTruthy();
});

test('同じ写真を二度取り込んでも増えない', async () => {
  const photo = { date: lastYear, createdAt: 5, image: new Uint8Array([1]), thumbnail: new Uint8Array([2]) };
  expect(await addPhoto(photo)).toBe(true);
  expect(await addPhoto(photo)).toBe(false);
  expect(await db.photos.count()).toBe(1);
});

test('追加した選択肢はすぐ選べて、重複は断る', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('link', { name: '設定' }));
  await user.type(await screen.findByLabelText('追加する選択肢'), 'サングラス');
  await user.click(screen.getByRole('button', { name: '追加' }));
  await screen.findByText('追加しました。');
  expect(await addExtra('サングラス')).toBe(false);
  expect(await addExtra('マスク')).toBe(false);

  await user.click(screen.getByRole('link', { name: '記録' }));
  await memo();
  await user.click(screen.getByText('ひとこと・薬・行動'));
  expect(await screen.findByRole('button', { name: 'サングラス' })).toBeTruthy();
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
  await saveLog({ ...emptyLog(first), memo: '先月の記録', pain: 5 });
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('link', { name: 'カレンダー' }));
  await user.click(await screen.findByRole('button', { name: '前の月' }));
  await user.click(await screen.findByRole('button', { name: /月1日 つらさ かなり強い/ }));
  expect((await memo()).value).toBe('先月の記録');
});

test('1日分の記録を削除できる', async () => {
  await saveLog({ ...emptyLog(today), memo: '消す' });
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  const user = userEvent.setup();
  render(<App />);
  expect((await memo()).value).toBe('消す');
  await user.click(screen.getByText('ひとこと・薬・行動'));
  await user.click(screen.getByRole('button', { name: 'この日の記録を削除' }));
  await waitFor(async () => expect((await memo()).value).toBe(''));
  expect(await db.logs.count()).toBe(0);
});
