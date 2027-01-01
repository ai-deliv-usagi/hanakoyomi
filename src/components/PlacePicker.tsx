import { useLiveQuery } from 'dexie-react-hooks';
import { MapPin } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getPlace, setPlace } from '../data/db';
import { loadPlaces, nearestPlace } from '../data/places';
import type { Place } from '../data/types';

export function PlacePicker({ onChosen }: { onChosen?: () => void }) {
  const place = useLiveQuery(getPlace);
  const [places, setPlaces] = useState<Place[]>([]);
  const [prefecture, setPrefecture] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const shownPrefecture = prefecture || place?.prefecture || '';

  useEffect(() => {
    loadPlaces().then(setPlaces, () => setError('地域の一覧を読み込めませんでした。'));
  }, []);

  async function choose(next: Place) {
    setError('');
    try {
      await setPlace(next);
      setPrefecture('');
      onChosen?.();
    } catch {
      setError('地域を保存できませんでした。');
    }
  }

  function locate() {
    setBusy(true);
    setError('');
    // 現在地は端末の中で最寄りの市区町村を探すのに使い、送信しない。
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setBusy(false);
        void choose(nearestPlace(places, coords.latitude, coords.longitude));
      },
      () => {
        setBusy(false);
        setError('現在地が分かりませんでした。下の一覧から選んでください。');
      },
      { timeout: 15_000, maximumAge: 600_000 },
    );
  }

  return (
    <div className="field">
      {place && (
        <p>
          <strong>
            {place.prefecture} {place.city}
          </strong>
        </p>
      )}
      <button type="button" className="outlined" disabled={busy || places.length === 0} onClick={locate}>
        <MapPin aria-hidden />
        {busy ? '確認中…' : '現在地から選ぶ'}
      </button>
      <div className="two-columns">
        <label>
          都道府県
          <select value={shownPrefecture} onChange={(event) => setPrefecture(event.target.value)}>
            <option value="" disabled />
            {[...new Set(places.map((item) => item.prefecture))].map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <label>
          市区町村
          <select
            value={place?.prefecture === shownPrefecture ? place.cityCode : ''}
            disabled={!shownPrefecture}
            onChange={(event) => {
              const next = places.find((item) => item.cityCode === event.target.value);
              if (next) void choose(next);
            }}
          >
            <option value="" disabled />
            {places
              .filter((item) => item.prefecture === shownPrefecture)
              .map((item) => (
                <option key={item.cityCode} value={item.cityCode}>
                  {item.city}
                </option>
              ))}
          </select>
        </label>
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
