import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Sun,
  type LucideIcon,
} from 'lucide-react';
import type { Weather } from '../data/types';

// キーは weatherLabel が返す言葉。
const ICONS: Record<string, LucideIcon> = {
  快晴: Sun,
  晴れ: Sun,
  晴れ時々くもり: CloudSun,
  くもり: Cloud,
  霧: CloudFog,
  霧雨: CloudDrizzle,
  着氷性の雨: CloudRain,
  小雨: CloudDrizzle,
  雨: CloudRain,
  強い雨: CloudRain,
  にわか雨: CloudRain,
  小雪: CloudSnow,
  雪: CloudSnow,
  大雪: CloudSnow,
  霧雪: CloudSnow,
  にわか雪: CloudSnow,
  雷雨: CloudLightning,
};

/** 天気の線画と、左が最高(赤)・右が最低(青)の気温。 */
export function WeatherGlance({ weather }: { weather: Weather }) {
  const Icon = ICONS[weather.description];
  const [max, min] = [Math.round(weather.maxC), Math.round(weather.minC)];
  return (
    <span className="weather">
      {Icon && <Icon aria-hidden strokeWidth={2.25} />}
      <small>{weather.description}</small>
      <span role="img" aria-label={`最高${max}度、最低${min}度`}>
        <b className="max">{max}°</b> / <b className="min">{min}°</b>
      </span>
    </span>
  );
}
