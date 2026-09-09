import type { City } from '../entities/City';
import type { WeatherForecast } from '../entities/WeatherForecast';
import type { WeatherApiClient } from '../interfaces/WeatherApiClient';
import type { WeatherCache } from '../interfaces/WeatherCache';
import { FORECAST_DAYS, WEATHER_CACHE_TTL_MS } from '../../shared/constants';

/**
 * The result of GetForecastForCity.
 * When the API call fails, the last cached data is returned together with an error flag so the
 * Presentation layer can show a degraded-state notice (ARCHITECTURE.md 4 and 6). With no cache at
 * all and a failed call, forecast is null and error is always populated.
 */
export interface ForecastResult {
  forecast: WeatherForecast | null;
  error: string | null;
}

export interface GetForecastForCityDeps {
  apiClient: WeatherApiClient;
  cache: WeatherCache;
  /** Cache lifetime in ms; defaults to WEATHER_CACHE_TTL_MS in shared/constants */
  ttlMs?: number;
  /** How many days to request; defaults to FORECAST_DAYS in shared/constants */
  days?: number;
  /** Injectable clock, for tests */
  now?: () => number;
}

/**
 * Create the GetForecastForCity use case. WeatherApiClient and WeatherCache are injected through
 * factory parameters - dependency injection without a container (DIP and KISS, RULES.md 1.5 and 3).
 * The use case neither knows nor needs to know which provider is behind the client.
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
      const message = err instanceof Error ? err.message : 'An unknown error occurred while fetching the weather';
      if (cached) {
        return { forecast: { ...cached.data, isStale: true }, error: message };
      }
      return { forecast: null, error: message };
    }
  };
}
