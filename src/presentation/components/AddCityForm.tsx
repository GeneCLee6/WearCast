import { useCallback, useEffect, useRef, useState } from 'react';
import { LocateFixed, Plus, Search, X } from 'lucide-react';
import type { City } from '../../domain/entities/City';
import { reverseGeocode, searchCities } from '../../data/adapters/OpenWeatherMapGeocoding';
import { createBrowserGeolocationProvider } from '../../data/adapters/BrowserGeolocationProvider';
import { useFavoriteCitiesStore } from '../../application/stores/useFavoriteCitiesStore';
import { strings } from '../strings';

/**
 * AddCityForm：新增城市入口（見 PRD.md 3.1、DESIGN.md 3.1）。
 * 只透過 Application 層的 store 寫入資料，不直接碰 localStorage（SRP）。
 *
 * 搜尋行為（防抖式即時搜尋，不需要按按鈕）：
 *   - 邊打字邊搜尋，但延遲 SEARCH_DEBOUNCE_MS 才真正送出，避免每一個字母打一次 API。
 *   - 清空輸入框 → 立刻清掉結果清單，不留殘影佔版面。
 *   - 加入城市後 → 清空查詢與結果，任務完成就把面板收起來。
 *   - 以遞增的 requestId 丟棄過期回應：打字很快時，先送出的請求可能後回來，
 *     沒有這道防護畫面會顯示上一個關鍵字的結果（經典的 race condition）。
 */

// 定位以 Domain 定義的 GeolocationProvider 介面取得（DIP，見 RULES.md 1.5）；
// 這裡建立一次即可，實作細節（navigator.geolocation）完全封裝在 Data 層。
const geolocationProvider = createBrowserGeolocationProvider();

/** 打字停頓多久才送出搜尋。太短會狂打 API，太長會覺得遲鈍。 */
const SEARCH_DEBOUNCE_MS = 350;

export function AddCityForm() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<City[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'locating' | 'error' | 'empty'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const addCity = useFavoriteCitiesStore((state) => state.addCity);

  /** 每送出一次搜尋就 +1；回應回來時若已不是最新的一筆就整筆丟棄 */
  const requestId = useRef(0);

  const clearSearch = useCallback(() => {
    requestId.current += 1; // 讓仍在飛行中的回應失效
    setQuery('');
    setResults([]);
    setStatus('idle');
    setErrorMessage(null);
  }, []);

  const runSearch = useCallback(async (term: string) => {
    const id = (requestId.current += 1);
    setStatus('loading');
    setErrorMessage(null);
    setInfoMessage(null);
    try {
      const found = await searchCities(term);
      if (requestId.current !== id) return; // 已有更新的查詢，這筆過期了
      setResults(found);
      setStatus(found.length === 0 ? 'empty' : 'idle');
    } catch (err) {
      if (requestId.current !== id) return;
      setStatus('error');
      setErrorMessage(err instanceof Error ? err.message : strings.addCity.unknownSearchError);
    }
  }, []);

  // 防抖：查詢字串穩定下來才送出。
  // 「清空輸入框要立刻清結果」則交給 handleQueryChange 處理，不在這裡同步 setState
  // （effect 內同步 setState 會多觸發一輪 render，oxlint 的 set-state-in-effect 也會擋）。
  useEffect(() => {
    const term = query.trim();
    if (!term) return;
    const timer = window.setTimeout(() => void runSearch(term), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [query, runSearch]);

  function handleQueryChange(value: string) {
    setQuery(value);
    // 清空（或只剩空白）時立刻收掉結果，不等防抖，也讓仍在飛行中的回應失效
    if (!value.trim()) {
      requestId.current += 1;
      setResults([]);
      setStatus('idle');
      setErrorMessage(null);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    // 按 Enter 時不等防抖，立刻搜尋
    e.preventDefault();
    const term = query.trim();
    if (term) void runSearch(term);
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
    // 加完就把整個搜尋面板收起來：留著其餘結果只是佔版面
    clearSearch();
    setInfoMessage(strings.addCity.added(city.nameEn));
  }

  return (
    <div className="add-city">
      <form onSubmit={handleSubmit} className="add-city__row">
        <div className="add-city__field">
          <Search className="add-city__field-icon" size={16} aria-hidden="true" />
          <input
            type="text"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder={strings.addCity.searchPlaceholder}
            aria-label={strings.addCity.searchLabel}
            className="add-city__input"
            autoComplete="off"
          />
          {query && (
            <button
              type="button"
              className="add-city__clear"
              onClick={clearSearch}
              aria-label={strings.addCity.clearSearch}
            >
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </div>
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
