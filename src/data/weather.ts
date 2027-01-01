import { addDays } from './dates';
import type { Place, Weather } from './types';

type DailyWeather = Omit<Weather, 'final' | 'fetchedAt'>;

/** 1日ごとの天気。予報のAPIは約3か月前までなので、それより前は過去データのAPIを使う。 */
export async function fetchWeather(place: Place, from: string, to: string, today: string): Promise<DailyWeather[]> {
  const endpoint =
    from >= addDays(today, -60)
      ? 'https://api.open-meteo.com/v1/forecast'
      : 'https://archive-api.open-meteo.com/v1/archive';
  const query = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,wind_speed_10m_max',
    wind_speed_unit: 'ms',
    timezone: 'Asia/Tokyo',
    start_date: from,
    end_date: to,
  });
  const response = await fetch(`${endpoint}?${query}`, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`weather: HTTP ${response.status}`);
  const { daily } = (await response.json()) as {
    daily: {
      time: string[];
      weather_code: (number | null)[];
      temperature_2m_max: (number | null)[];
      temperature_2m_min: (number | null)[];
      wind_speed_10m_max: (number | null)[];
    };
  };
  return daily.time.flatMap((date, i) => {
    const maxC = daily.temperature_2m_max[i];
    const minC = daily.temperature_2m_min[i];
    const windMps = daily.wind_speed_10m_max[i];
    if (typeof maxC !== 'number' || typeof minC !== 'number' || typeof windMps !== 'number') return [];
    return [{ date, description: weatherLabel(daily.weather_code[i]), maxC, minC, windMps }];
  });
}

/** WMO天気コードの日本語表記。 */
export function weatherLabel(code: unknown): string {
  switch (code) {
    case 0: return '快晴';
    case 1: return '晴れ';
    case 2: return '晴れ時々くもり';
    case 3: return 'くもり';
    case 45: case 48: return '霧';
    case 51: case 53: case 55: return '霧雨';
    case 56: case 57: case 66: case 67: return '着氷性の雨';
    case 61: return '小雨';
    case 63: return '雨';
    case 65: return '強い雨';
    case 71: return '小雪';
    case 73: return '雪';
    case 75: return '大雪';
    case 77: return '霧雪';
    case 80: case 81: case 82: return 'にわか雨';
    case 85: case 86: return 'にわか雪';
    case 95: case 96: case 99: return '雷雨';
    default: return '不明';
  }
}
