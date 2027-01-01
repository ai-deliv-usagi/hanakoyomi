import { addDays, yearsBefore } from './dates';

/** その日を含む月の、すべての日。 */
function monthOf(date: string): string[] {
  const first = `${date.slice(0, 7)}-01`;
  return Array.from({ length: 31 }, (_, i) => addDays(first, i)).filter((day) => day.startsWith(date.slice(0, 7)));
}

/** 何年か前の、今日と同じ月。 */
export const sameMonth = (today: string, years: number): string[] => monthOf(yearsBefore(today, years));

/** 月の残りが1週間を切ったら、これからの参考になる翌月も見せる。 */
export function upcomingMonth(today: string, years: number): string[] {
  if (addDays(today, 7).startsWith(today.slice(0, 7))) return [];
  return monthOf(addDays(sameMonth(today, years).at(-1)!, 1));
}

export const monthNumber = (date: string): number => Number(date.slice(5, 7));

const PERIODS = ['上旬', '中旬', '下旬'] as const;
const periodOf = (date: string) => Math.min(2, Math.floor((Number(date.slice(8)) - 1) / 10));

const range = (maxes: number[]) => [Math.round(Math.min(...maxes)), Math.round(Math.max(...maxes))] as const;

/** 「最高8〜12℃くらい」。平均は出さず、幅で伝える。 */
export function warmth(maxes: number[]): string | null {
  if (maxes.length === 0) return null;
  const [low, high] = range(maxes);
  return low === high ? `最高${low}℃くらい` : `最高${low}〜${high}℃くらい`;
}

/** 月の初めと終わりで気温が違うので、上旬と下旬に分けて伝える。 */
export function warmthTrend(days: { date: string; maxC: number }[]): string | null {
  const [early, late] = [0, 2].map((period) =>
    days.filter((day) => periodOf(day.date) === period).map((day) => day.maxC),
  );
  const whole = warmth(days.map((day) => day.maxC));
  if (early!.length < 5 || late!.length < 5) return whole;
  const [[low1, high1], [low2, high2]] = [range(early!), range(late!)];
  if (Math.abs(low1 - low2) <= 2 && Math.abs(high1 - high2) <= 2) return whole;
  return `最高は上旬${low1}〜${high1}℃、下旬${low2}〜${high2}℃くらい`;
}

/** 花粉が月のいつごろ多かったか。 */
export function pollenTrend(days: { date: string; level: string | null }[]): string | null {
  const known = days.filter((day) => day.level !== null);
  if (known.length === 0) return null;
  const isHeavy = (day: { level: string | null }) => day.level === '多い' || day.level === '非常に多い';
  const heavy = PERIODS.map((_, period) => {
    const own = known.filter((day) => periodOf(day.date) === period);
    return own.length > 0 && own.filter(isHeavy).length * 2 >= own.length;
  });
  const names = PERIODS.filter((_, period) => heavy[period]);
  if (names.length === 3) return '花粉は1か月を通して多めでした';
  if (names.length === 0) {
    if (known.some(isHeavy)) return '花粉が多い日もありました';
    return known.filter((day) => day.level === '少ない').length * 2 >= known.length
      ? '花粉は少なめでした'
      : '花粉はやや多めでした';
  }
  if (heavy[2] && !heavy[0]) return `花粉は${names[0]}から多くなりました`;
  if (heavy[0] && !heavy[2]) return `花粉は${names.at(-1)}まで多めでした`;
  return `花粉は${names.join('と')}に多めでした`;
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
