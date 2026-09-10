import type { WeatherForecast } from '../../domain/entities/WeatherForecast';
import type { CachedWeather, WeatherCache } from '../../domain/interfaces/WeatherCache';
import { STORAGE_KEYS } from '../../shared/constants';

function keyFor(cityId: string): string {
  return `${STORAGE_KEYS.weatherCachePrefix}${cityId}`;
}

/**
 * LocalStorageWeatherCache: the WeatherCache interface backed by localStorage.
 * It answers only "is this cached, and has it expired?" and never knows which API produced the data
 * (SRP, RULES.md 1.1).
 */
export function createLocalStorageWeatherCache(storage: Storage = window.localStorage): WeatherCache {
  return {
    get(cityId: string): CachedWeather | null {
      try {
        const raw = storage.getItem(keyFor(cityId));
        if (!raw) return null;
        const parsed = JSON.parse(raw) as CachedWeather;
        return parsed;
      } catch {
        // Treat corrupted data as a cache miss rather than crashing (the degradation principle in
        // ARCHITECTURE.md 6)
        return null;
      }
    },
    set(cityId: string, data: WeatherForecast, expiresAt: number): void {
      const payload: CachedWeather = { data, expiresAt };
      try {
        storage.setItem(keyFor(cityId), JSON.stringify(payload));
      } catch {
        // Fail silently when localStorage is full or unavailable; the current render is unaffected
      }
    },
  };
}
