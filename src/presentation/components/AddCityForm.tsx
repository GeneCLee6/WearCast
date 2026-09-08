import { useState } from 'react';
import type { City } from '../../domain/entities/City';
import { reverseGeocode, searchCities } from '../../data/adapters/OpenWeatherMapGeocoding';
import { createBrowserGeolocationProvider } from '../../data/adapters/BrowserGeolocationProvider';
import { useFavoriteCitiesStore } from '../../application/stores/useFavoriteCitiesStore';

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
      setErrorMessage(err instanceof Error ? err.message : '搜尋城市時發生未知錯誤');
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
        setErrorMessage('找到了你的位置，但查不到對應的城市名稱，請改用搜尋新增');
        return;
      }
      addCity(city);
      setStatus('idle');
      setInfoMessage(`已加入目前位置：${city.nameZh}`);
    } catch (err) {
      setStatus('error');
      setErrorMessage(err instanceof Error ? err.message : '取得目前位置時發生未知錯誤');
    }
  }

  function handleAdd(city: City) {
    addCity(city);
    setResults((prev) => prev.filter((c) => c.id !== city.id));
  }

  return (
    <div className="add-city-form">
      <form onSubmit={handleSearch} className="add-city-form__row">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜尋城市名稱，例如 Tokyo"
          aria-label="搜尋城市名稱"
          className="add-city-form__input"
        />
        <button type="submit" className="add-city-form__submit" disabled={status === 'loading'}>
          {status === 'loading' ? '搜尋中…' : '搜尋'}
        </button>
      </form>

      <button
        type="button"
        className="add-city-form__locate"
        onClick={handleUseCurrentLocation}
        disabled={status === 'locating'}
      >
        {status === 'locating' ? '定位中…' : '📍 使用目前位置'}
      </button>

      {status === 'error' && errorMessage && <p className="add-city-form__message add-city-form__message--error">{errorMessage}</p>}
      {status === 'empty' && <p className="add-city-form__message">查無此城市，請確認名稱是否正確</p>}
      {infoMessage && <p className="add-city-form__message">{infoMessage}</p>}

      {results.length > 0 && (
        <ul className="add-city-form__results">
          {results.map((city) => (
            <li key={city.id} className="add-city-form__result">
              <span>
                {city.nameEn}（{city.countryEn}）
              </span>
              <button type="button" onClick={() => handleAdd(city)}>
                新增
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
