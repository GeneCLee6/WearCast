import { useState } from 'react';
import { LocateFixed, Plus, Search } from 'lucide-react';
import type { City } from '../../domain/entities/City';
import { reverseGeocode, searchCities } from '../../data/adapters/OpenWeatherMapGeocoding';
import { createBrowserGeolocationProvider } from '../../data/adapters/BrowserGeolocationProvider';
import { useFavoriteCitiesStore } from '../../application/stores/useFavoriteCitiesStore';
import { strings } from '../strings';

/**
 * AddCityForm：新增城市入口（見 PRD.md 3.1、DESIGN.md 3.1）。
 * 只透過 Application 層的 store 寫入資料，不直接碰 localStorage（SRP）。
 */

// 定位以 Domain 定義的 GeolocationProvider 介面取得（DIP，見 RULES.md 1.5）；
// 這裡建立一次即可，實作細節（navigator.geolocation）完全封裝在 Data 層。
const geolocationProvider = createBrowserGeolocationProvider();

export function AddCityForm() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<City[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'locating' | 'error' | 'empty'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const addCity = useFavoriteCitiesStore((state) => state.addCity);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;

    setStatus('loading');
    setErrorMessage(null);
    setInfoMessage(null);
    try {
      const found = await searchCities(query);
      setResults(found);
      setStatus(found.length === 0 ? 'empty' : 'idle');
    } catch (err) {
      setStatus('error');
      setErrorMessage(err instanceof Error ? err.message : strings.addCity.unknownSearchError);
    }
  }

  /**
   * 「使用目前位置」：取得座標 → 反查城市 → 加入清單。
   * 使用者拒絕授權、裝置不支援、定位逾時都會顯示明確訊息，不會讓畫面卡住或崩潰。
   */
  async function handleUseCurrentLocation() {
    setStatus('locating');
    setErrorMessage(null);
    setInfoMessage(null);
    try {
      const { latitude, longitude } = await geolocationProvider.getCurrentPosition();
      const city = await reverseGeocode(latitude, longitude);
      if (!city) {
        setStatus('error');
        setErrorMessage(strings.addCity.reverseLookupFailed);
        return;
      }
      addCity(city);
      setStatus('idle');
      setInfoMessage(strings.addCity.addedFromLocation(city.nameEn));
    } catch (err) {
      setStatus('error');
      setErrorMessage(err instanceof Error ? err.message : strings.addCity.unknownLocationError);
    }
  }

  function handleAdd(city: City) {
    addCity(city);
    setResults((prev) => prev.filter((c) => c.id !== city.id));
  }

  return (
    <div className="add-city">
      <form onSubmit={handleSearch} className="add-city__row">
        <div className="add-city__field">
          <Search className="add-city__field-icon" size={16} aria-hidden="true" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={strings.addCity.searchPlaceholder}
            aria-label={strings.addCity.searchLabel}
            className="add-city__input"
          />
        </div>
        <button type="submit" className="btn btn--primary" disabled={status === 'loading'}>
          {status === 'loading' ? strings.addCity.searching : strings.addCity.search}
        </button>
      </form>

      <button
        type="button"
        className="btn btn--ghost add-city__locate"
        onClick={handleUseCurrentLocation}
        disabled={status === 'locating'}
      >
        <LocateFixed size={16} aria-hidden="true" />
        {status === 'locating' ? strings.addCity.locating : strings.addCity.useMyLocation}
      </button>

      {status === 'error' && errorMessage && <p className="add-city__message add-city__message--error">{errorMessage}</p>}
      {status === 'empty' && <p className="add-city__message">{strings.addCity.noResults}</p>}
      {infoMessage && <p className="add-city__message">{infoMessage}</p>}

      {results.length > 0 && (
        <ul className="add-city__results">
          {results.map((city) => (
            <li key={city.id} className="add-city__result">
              <span className="add-city__result-name">
                {city.nameEn}
                <span className="add-city__result-country">{city.countryEn}</span>
              </span>
              <button type="button" className="btn btn--small" onClick={() => handleAdd(city)}>
                <Plus size={14} aria-hidden="true" />
                {strings.addCity.add}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
