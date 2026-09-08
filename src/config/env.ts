/**
 * 集中讀取環境變數並提供型別化的設定物件。
 * 其餘程式碼一律透過此模組取得設定，不直接讀 `import.meta.env`（DRY，見 ARCHITECTURE.md 第 5 節 / RULES.md 第 2 節）。
 */

export type WeatherProvider = 'openweathermap' | 'weatherapi';

export interface AppConfig {
  weatherApiKey: string;
  weatherProvider: WeatherProvider;
  /** API Key 是否已設定；未設定時 UI 應顯示明確的設定引導畫面，而非嘗試打 API 後才失敗 */
  isWeatherApiConfigured: boolean;
  /**
   * 是否改用假資料 Adapter（僅供本機開發肉眼驗證「有資料」的畫面）。
   * Dev-only seam: never enabled in a production build（下方 readConfig 以 import.meta.env.DEV 強制關閉）。
   */
  useMockWeather: boolean;
}

function resolveProvider(raw: string | undefined): WeatherProvider {
  return raw === 'weatherapi' ? 'weatherapi' : 'openweathermap';
}

function readConfig(): AppConfig {
  const weatherApiKey = import.meta.env.VITE_WEATHER_API_KEY ?? '';
  const weatherProvider = resolveProvider(import.meta.env.VITE_WEATHER_PROVIDER);

  // 僅開發模式可啟用假資料；正式建置一律為 false，避免 mock 意外成為預設路徑
  const useMockWeather = import.meta.env.DEV && import.meta.env.VITE_USE_MOCK_WEATHER === 'true';

  return {
    weatherApiKey,
    weatherProvider,
    isWeatherApiConfigured: weatherApiKey.trim().length > 0 || useMockWeather,
    useMockWeather,
  };
}

/** App 設定單例，全專案唯一讀取 import.meta.env 的地方 */
export const appConfig: AppConfig = readConfig();
