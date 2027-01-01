import type { DailyLog, Place, Pollen } from './types';

const ENDPOINT = 'https://wxtech.weathernews.com/opendata/v1/pollen';

/** 期間内の日ごとの合計。データのない日は含まない。期間は31日以内。 */
export async function fetchPollen(cityCode: string, from: string, to: string): Promise<Map<string, number>> {
  const query = new URLSearchParams({
    citycode: cityCode,
    start: from.replaceAll('-', ''),
    end: to.replaceAll('-', ''),
  });
  const response = await fetch(`${ENDPOINT}?${query}`, { signal: AbortSignal.timeout(15_000) });
  const totals = new Map<string, number>();
  // 飛散シーズン以外は 404 が返る。
  if (response.status === 404) return totals;
  if (!response.ok) throw new Error(`pollen: HTTP ${response.status}`);

  // citycode,date,pollen の1時間ごとのCSV。欠測は -9999。
  for (const line of (await response.text()).trim().split(/\r?\n/).slice(1)) {
    const [, time, value] = line.split(',');
    const count = Number(value);
    if (!time || !Number.isFinite(count) || count < 0) continue;
    const date = time.slice(0, 10);
    totals.set(date, (totals.get(date) ?? 0) + count);
  }
  return totals;
}

/** 花粉情報でよく使われる区切り（10・30・50個/cm²/日）による目安。測り方が違うので厳密な対応ではない。 */
export function levelOf(count: number): string {
  if (count < 10) return '少ない';
  if (count < 30) return 'やや多い';
  if (count < 50) return '多い';
  return '非常に多い';
}

/** 実測値は種類を区別しないので、主な飛散時期から推定する。 */
export function estimateKinds(date: string, place: Place | null): string[] {
  const day = Number(date.slice(5).replace('-', ''));
  const within = (from: number, to: number) => day >= from && day <= to;
  const region = place?.cityCode.slice(0, 2);
  const kinds: string[] = [];
  if (region === '01') {
    if (within(420, 610)) kinds.push('シラカバ');
    if (within(601, 831)) kinds.push('イネ科');
    return kinds;
  }
  // 沖縄にはスギとヒノキがほとんどない。
  if (region !== '47') {
    if (within(201, 420)) kinds.push('スギ');
    if (within(325, 510)) kinds.push('ヒノキ');
  }
  if (within(511, 731)) kinds.push('イネ科');
  if (within(815, 1020)) kinds.push('ブタクサ');
  return kinds;
}

/** 花粉の量が出せない理由。時期外・取得の失敗・まだデータがない、を区別する。 */
export function missingReason(measured: Pollen | undefined, date: string, isToday: boolean, failed: boolean): string {
  if (!measured) return failed ? '花粉を取得できませんでした' : '花粉を確認中…';
  // 観測はおよそ2月から7月まで。秋のブタクサの時期などもあるので、「花粉の時期外」とは書かない。
  const month = Number(date.slice(5, 7));
  if (month < 2 || month > 7) return '花粉は観測の時期外';
  return isToday ? '花粉データはまだありません' : '花粉データなし';
}

/** 手で直した内容を優先し、なければ自動の値を使う。 */
export function effectivePollen(
  log: DailyLog | undefined,
  measured: Pollen | undefined,
  date: string,
  place: Place | null,
): { kinds: string[]; level: string | null; count: number | null } {
  const count = measured?.count ?? null;
  return {
    kinds: log?.pollenKinds ?? estimateKinds(date, place),
    level: log?.pollenLevel ?? (count === null ? null : levelOf(count)),
    count,
  };
}
