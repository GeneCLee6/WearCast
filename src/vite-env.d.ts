/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_WEATHER_API_KEY?: string;
  readonly VITE_WEATHER_PROVIDER?: string;
  /** 開發專用：設為 'true' 時改用 MockWeatherApiClient 的假資料（見 src/config/env.ts） */
  readonly VITE_USE_MOCK_WEATHER?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
