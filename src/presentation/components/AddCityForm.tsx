import { useState } from 'react';
import type { City } from '../../domain/entities/City';
import { searchCities } from '../../data/adapters/OpenWeatherMapGeocoding';
import { appConfig } from '../../config/env';
import { useFavoriteCitiesStore } from '../../application/stores/useFavoriteCitiesStore';

/**
 * AddCityForm：新增城市入口（見 PRD.md 3.1、DESIGN.md 3.1）。
 * 只透過 Application 層的 store 寫入資料，不直接碰 localStorage（SRP）。
 */
export function AddCityForm() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<City[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error' | 'empty'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const addCity = useFavoriteCitiesStore((state) => state.addCity);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;

    if (!appConfig.isWeatherApiConfigured) {
      setStatus('error');
      setErrorMessage('尚未設定天氣 API Key，無法搜尋城市（請設定 .env 的 VITE_WEATHER_API_KEY）');
      return;
    }

    setStatus('loading');
    setErrorMessage(null);
    try {
      const found = await searchCities(query, appConfig.weatherApiKey);
      setResults(found);
      setStatus(found.length === 0 ? 'empty' : 'idle');
    } catch (err) {
      setStatus('error');
      setErrorMessage(err instanceof Error ? err.message : '搜尋城市時發生未知錯誤');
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

      {status === 'error' && errorMessage && <p className="add-city-form__message add-city-form__message--error">{errorMessage}</p>}
      {status === 'empty' && <p className="add-city-form__message">查無此城市，請確認名稱是否正確</p>}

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
