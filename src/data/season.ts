import { addDays, yearsBefore } from './dates';

/** 「今ごろ」と呼べる幅。前後1週間なら、毎日少しずつ入れ替わる。 */
const AROUND_DAYS = 7;

/** 何年か前の、その日の前後1週間。 */
export function aroundDay(date: string, years: number): string[] {
  const center = yearsBefore(date, years);
  return Array.from({ length: AROUND_DAYS * 2 + 1 }, (_, i) => addDays(center, i - AROUND_DAYS));
}

/** 「最高8〜12℃くらい」。平均は出さず、幅で伝える。 */
export function warmth(maxes: number[]): string | null {
  if (maxes.length === 0) return null;
  const [low, high] = [Math.round(Math.min(...maxes)), Math.round(Math.max(...maxes))];
  return low === high ? `最高${low}℃くらい` : `最高${low}〜${high}℃くらい`;
}

/** 後ろに文を続けるときと、そこで言い切るときの形。 */
type Phrase = { joined: string; closed: string };
const was = (text: string): Phrase => ({ joined: `${text}で`, closed: `${text}でした` });

/** 花粉の量と、シーズンの入り口か終わりか。days は日付順。 */
export function pollenTrend(days: { level: string | null }[]): Phrase | null {
  const known = days.filter((day) => day.level !== null);
  if (known.length === 0) return null;
  const isHeavy = (day: { level: string | null }) => day.level === '多い' || day.level === '非常に多い';
  const mostly = (part: typeof days) => {
    const own = part.filter((day) => day.level !== null);
    return own.length > 0 ? own.filter(isHeavy).length * 2 >= own.length : null;
  };
  const before = mostly(days.slice(0, AROUND_DAYS));
  const after = mostly(days.slice(-AROUND_DAYS));
  if (before === false && after) return { joined: '花粉が増えはじめ', closed: '花粉が増えはじめました' };
  if (before && after === false) return { joined: '花粉が減りはじめ', closed: '花粉が減りはじめました' };
  if (mostly(days)) return was('花粉は多め');
  if (known.some(isHeavy)) return { joined: '花粉が多い日もあり', closed: '花粉が多い日もありました' };
  return was(known.filter((day) => day.level === '少ない').length * 2 >= known.length ? '花粉は少なめ' : '花粉はやや多め');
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

/** 「最高8〜12℃くらい。」「花粉は少なめで、少しつらい日が多めでした。」 分かるものだけでつなぐ。 */
export function summarize(days: { maxC: number | null; level: string | null; pain: number | null }[]): string[] {
  const warm = warmth(days.flatMap((day) => day.maxC ?? []));
  const pollen = pollenTrend(days);
  const felt = mood(days.flatMap((day) => day.pain ?? []));
  const rest = pollen && felt ? `${pollen.joined}、${felt}` : (pollen?.closed ?? felt);
  return [warm, rest].flatMap((text) => (text ? [`${text}。`] : []));
}
