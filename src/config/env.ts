/**
 * 集中讀取環境變數並提供型別化的設定物件。
 * 其餘程式碼一律透過此模組取得設定，不直接讀 `import.meta.env`（DRY，見 ARCHITECTURE.md 第 5 節 / RULES.md 第 2 節）。
 *
 * 安全性（重要）：這裡只會出現「可以公開」的設定。
 * Vite 的 `VITE_` 前綴變數會被編譯進前端 bundle，任何人都讀得到，因此 **API Key 不在此處管理**——
 * 金鑰只存在於伺服器端環境變數（WEATHER_API_KEY / WEATHERAPI_COM_KEY，無 VITE_ 前綴），
 * 由 api/weather.ts 的反向代理使用。前端要知道「金鑰有沒有設定」時，改問 /api/weather?op=status
 * （見 src/application/stores/useApiStatusStore.ts）。
 */

export type WeatherProvider = 'openweathermap' | 'weatherapi';

export interface AppConfig {
  /** 要使用哪一個天氣供應商的 Adapter（不是機密，可安全地放在前端） */
  weatherProvider: WeatherProvider;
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
  // 僅開發模式可啟用假資料；正式建置一律為 false，避免 mock 意外成為預設路徑
  const useMockWeather = import.meta.env.DEV && import.meta.env.VITE_USE_MOCK_WEATHER === 'true';

  return {
    weatherProvider: resolveProvider(import.meta.env.VITE_WEATHER_PROVIDER),
    useMockWeather,
  };
}

/** App 設定單例，全專案唯一讀取 import.meta.env 的地方 */
export const appConfig: AppConfig = readConfig();
