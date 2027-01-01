import { effectivePollen, missingReason } from './pollen';
import { PAIN_LABELS, type DailyLog, type Place, type Pollen, type Weather } from './types';

/** シェアする短い文。数値、症状、ひとこと、地域は入れない。 */
export function shareText({
  today,
  month,
  log,
  pollen,
  weather,
  place,
}: {
  today: string;
  /** 表示中の月の1日。 */
  month: string;
  log: DailyLog | undefined;
  pollen: Pollen | undefined;
  weather: Weather | undefined;
  place: Place | null;
}): string {
  if (!log || log.pain === null || month.slice(0, 7) !== today.slice(0, 7)) {
    return `${Number(month.slice(5, 7))}月のはなこよみ`;
  }
  const { level } = effectivePollen(log, pollen, today, place);
  const reason = pollen && missingReason(pollen, today, false);
  const around = [
    weather?.description,
    level ? `花粉は「${level}」` : reason === 'off-season' ? '花粉は観測の時期外' : null,
  ].filter(Boolean);
  return `今日は「${PAIN_LABELS[log.pain]}」。${around.length > 0 ? `${around.join('、')}。` : ''}`;
}
