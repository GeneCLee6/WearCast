/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_WEATHER_PROVIDER?: string;
  /** Development only: 'true' switches to the MockWeatherApiClient fixtures (see src/config/env.ts) */
  readonly VITE_USE_MOCK_WEATHER?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
