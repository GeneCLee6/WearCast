/**
 * Reads the environment once and exposes a typed configuration object.
 * Every other module gets configuration from here and never touches `import.meta.env` directly
 * (DRY, ARCHITECTURE.md 5 and RULES.md 2).
 *
 * Security (important): only publishable configuration appears here.
 * Vite compiles `VITE_`-prefixed variables into the client bundle where anyone can read them, so
 * **no API key is managed in this file**. Keys exist solely as server-side variables
 * (WEATHER_API_KEY, WEATHERAPI_COM_KEY, without the prefix) used by the api/weather.ts proxy.
 * When the client needs to know whether a key is configured, it asks /api/weather?op=status
 * (see src/application/stores/useApiStatusStore.ts).
 */

export type WeatherProvider = 'openmeteo' | 'openweathermap' | 'weatherapi';

export interface AppConfig {
  /** Which weather provider adapter to use. Not a secret, so it is safe on the client. */
  weatherProvider: WeatherProvider;
  /**
   * Whether to use the fixture adapter, so the populated UI can be checked locally without a key.
   * A dev-only seam: readConfig below forces it off in production via import.meta.env.DEV.
   */
  useMockWeather: boolean;
}

/**
  * Open-Meteo is the default: it needs no API key, returns genuine hourly data and a UV index, and
  * forecasts further out than the OpenWeatherMap free tier. An unrecognised value falls back to it
  * rather than to a provider that would then demand a key nobody configured.
  */
function resolveProvider(raw: string | undefined): WeatherProvider {
  if (raw === 'weatherapi') return 'weatherapi';
  if (raw === 'openweathermap') return 'openweathermap';
  return 'openmeteo';
}

function readConfig(): AppConfig {
  // Fixtures are only available in development. Production builds hard-code false, so mock data can
  // never quietly become the default path.
  const useMockWeather = import.meta.env.DEV && import.meta.env.VITE_USE_MOCK_WEATHER === 'true';

  return {
    weatherProvider: resolveProvider(import.meta.env.VITE_WEATHER_PROVIDER),
    useMockWeather,
  };
}

/** The configuration singleton - the only place in the project that reads import.meta.env */
export const appConfig: AppConfig = readConfig();
