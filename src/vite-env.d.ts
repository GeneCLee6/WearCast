/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_WEATHER_API_KEY?: string;
  readonly VITE_WEATHER_PROVIDER?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
