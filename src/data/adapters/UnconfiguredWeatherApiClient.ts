import type { WeatherApiClient } from '../../domain/interfaces/WeatherApiClient';

/**
 * UnconfiguredWeatherApiClient：當使用者尚未設定 VITE_WEATHER_API_KEY 時使用的替代實作。
 *
 * 這是 LSP 的實際應用：即使「沒有 API Key」也是一種可替換的 WeatherApiClient 實作，
 * 上層（GetForecastForCity / Zustand store）完全不需要另外寫 `if (!apiKey) {...}` 的特殊判斷，
 * 只要呼叫 getCurrentAndForecast() 就會得到一致、可預期的錯誤，走一般的錯誤處理流程即可。
 */
export function createUnconfiguredWeatherApiClient(): WeatherApiClient {
  return {
    async getCurrentAndForecast() {
      throw new Error('尚未設定天氣 API Key，請在專案根目錄的 .env 檔案中設定 VITE_WEATHER_API_KEY');
    },
  };
}
