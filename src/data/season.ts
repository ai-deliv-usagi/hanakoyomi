import { addDays, yearsBefore } from './dates';

/** 「今ごろ」とみなす、前後の日数。 */
export const SPAN = 3;

export function seasonDates(today: string, years: number): string[] {
  const center = yearsBefore(today, years);
  return Array.from({ length: SPAN * 2 + 1 }, (_, i) => addDays(center, i - SPAN));
}

const range = (maxes: number[]) => [Math.round(Math.min(...maxes)), Math.round(Math.max(...maxes))] as const;

/** 「最高8〜12℃くらい」。平均は出さず、幅で伝える。 */
export function warmth(maxes: number[]): string | null {
  if (maxes.length === 0) return null;
  const [low, high] = range(maxes);
  return low === high ? `最高${low}℃くらい` : `最高${low}〜${high}℃くらい`;
}

/** 今日の最高気温を、去年の幅と比べた言葉。 */
export function compareWarmth(todayMax: number, maxes: number[]): string | null {
  if (maxes.length === 0) return null;
  const [low, high] = range(maxes);
  const max = Math.round(todayMax);
  if (max > high) return '今日は去年よりあたたかめ';
  if (max < low) return '今日は去年より寒め';
  return '今日も同じくらい';
}

const DAYS = ['元気な日', '少しつらい日', 'つらい日', 'かなりつらい日'] as const;

/** つらさの傾向を言葉だけで表す。日数や平均は出さない。 */
export function mood(pains: number[]): string | null {
  if (pains.length === 0) return null;
  const counts = DAYS.map((_, pain) => pains.filter((value) => value === pain).length);
  const most = Math.max(...counts);
  const modes = counts.flatMap((count, pain) => (count === most ? [pain] : []));
  if (modes.length === 1) return `${DAYS[modes[0]!]}が${pains.length === 1 ? 'ありました' : '多めでした'}`;
  return pains.includes(0) ? '元気な日も、つらい日もありました' : 'つらい日がありました';
}
