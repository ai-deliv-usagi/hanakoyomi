import type { Place } from './types';

// places.json: 都道府県ごとの [市区町村コード, 名前, 緯度, 経度]
// コードは花粉データの市区町村一覧、座標は code4fukui/localgovjp (CC0) による役所の位置。
type PlaceRows = Record<string, [code: string, city: string, latitude: number, longitude: number][]>;

/** 一覧は大きいので、地域を選ぶときだけ読み込む。 */
export async function loadPlaces(): Promise<Place[]> {
  const rows = (await import('./places.json')).default as unknown as PlaceRows;
  return Object.entries(rows).flatMap(([prefecture, cities]) =>
    cities.map(([cityCode, city, latitude, longitude]) => ({ cityCode, prefecture, city, latitude, longitude })),
  );
}

export function nearestPlace(places: Place[], latitude: number, longitude: number): Place {
  const scale = Math.cos((latitude * Math.PI) / 180);
  const distance = (place: Place) =>
    (place.latitude - latitude) ** 2 + ((place.longitude - longitude) * scale) ** 2;
  return places.reduce((best, place) => (distance(place) < distance(best) ? place : best));
}
