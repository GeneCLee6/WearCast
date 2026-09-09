import type { WeatherForecast } from '../entities/WeatherForecast';

/**
 * WeatherCache: the caching abstraction (ISP: only whether data exists and whether it has expired -
 * never which API produced it).
 * Implemented in the Data layer by LocalStorageWeatherCache.
 */
export interface WeatherCache {
  /** Return the cached entry, or null when absent. Expiry is not evaluated here; the caller decides
      what to do with expiresAt. */
  get(cityId: string): CachedWeather | null;
  set(cityId: string, data: WeatherForecast, expiresAt: number): void;
}

export interface CachedWeather {
  data: WeatherForecast;
  expiresAt: number;
}
