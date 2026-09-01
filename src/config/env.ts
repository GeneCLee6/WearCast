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
}

function resolveProvider(raw: string | undefined): WeatherProvider {
  return raw === 'weatherapi' ? 'weatherapi' : 'openweathermap';
}

function readConfig(): AppConfig {
  const weatherApiKey = import.meta.env.VITE_WEATHER_API_KEY ?? '';
  const weatherProvider = resolveProvider(import.meta.env.VITE_WEATHER_PROVIDER);

  return {
    weatherApiKey,
    weatherProvider,
    isWeatherApiConfigured: weatherApiKey.trim().length > 0,
  };
}

/** App 設定單例，全專案唯一讀取 import.meta.env 的地方 */
export const appConfig: AppConfig = readConfig();
