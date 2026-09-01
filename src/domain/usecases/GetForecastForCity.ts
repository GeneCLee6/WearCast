import type { City } from '../entities/City';
import type { WeatherForecast } from '../entities/WeatherForecast';
import type { WeatherApiClient } from '../interfaces/WeatherApiClient';
import type { WeatherCache } from '../interfaces/WeatherCache';
import { FORECAST_DAYS, WEATHER_CACHE_TTL_MS } from '../../shared/constants';

/**
 * GetForecastForCity 的執行結果。
 * API 呼叫失敗時回傳「最後一次快取資料 + 錯誤旗標」，由 Presentation 層顯示降級提示
 * （見 ARCHITECTURE.md 第 4、6 節）。完全無快取且 API 失敗時 forecast 為 null，error 一定有值。
 */
export interface ForecastResult {
  forecast: WeatherForecast | null;
  error: string | null;
}

export interface GetForecastForCityDeps {
  apiClient: WeatherApiClient;
  cache: WeatherCache;
  /** 快取有效期（毫秒），預設取 shared/constants 的 WEATHER_CACHE_TTL_MS */
  ttlMs?: number;
  /** 預報天數，預設取 shared/constants 的 FORECAST_DAYS */
  days?: number;
  /** 可注入時間來源，方便測試 */
  now?: () => number;
}

/**
 * 建立 GetForecastForCity 用例。透過工廠函式注入 WeatherApiClient 與 WeatherCache（DIP + KISS 的依賴注入方式，
 * 見 RULES.md 1.5 / 3）。此用例本身不知道也不需要知道實際使用哪個 API 供應商。
 */
export function createGetForecastForCity(deps: GetForecastForCityDeps) {
  const ttlMs = deps.ttlMs ?? WEATHER_CACHE_TTL_MS;
  const days = deps.days ?? FORECAST_DAYS;
  const now = deps.now ?? (() => Date.now());

  return async function getForecastForCity(city: City): Promise<ForecastResult> {
    const cached = deps.cache.get(city.id);
    const cacheIsFresh = cached !== null && now() < cached.expiresAt;

    if (cacheIsFresh && cached) {
      return { forecast: cached.data, error: null };
    }

    try {
      const fresh = await deps.apiClient.getCurrentAndForecast(city, days);
      deps.cache.set(city.id, fresh, now() + ttlMs);
      return { forecast: fresh, error: null };
    } catch (err) {
      const message = err instanceof Error ? err.message : '取得天氣資料時發生未知錯誤';
      if (cached) {
        return { forecast: { ...cached.data, isStale: true }, error: message };
      }
      return { forecast: null, error: message };
    }
  };
}
