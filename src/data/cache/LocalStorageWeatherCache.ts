import type { WeatherForecast } from '../../domain/entities/WeatherForecast';
import type { CachedWeather, WeatherCache } from '../../domain/interfaces/WeatherCache';
import { STORAGE_KEYS } from '../../shared/constants';

function keyFor(cityId: string): string {
  return `${STORAGE_KEYS.weatherCachePrefix}${cityId}`;
}

/**
 * LocalStorageWeatherCache：以 localStorage 實作 WeatherCache 介面。
 * 只負責「資料存不存在、有沒有過期」，不知道資料從哪個 API 來（SRP，見 RULES.md 1.1）。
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
        // 資料損毀時視為無快取，不讓 App 崩潰（呼應 ARCHITECTURE.md 第 6 節的降級原則）
        return null;
      }
    },
    set(cityId: string, data: WeatherForecast, expiresAt: number): void {
      const payload: CachedWeather = { data, expiresAt };
      try {
        storage.setItem(keyFor(cityId), JSON.stringify(payload));
      } catch {
        // localStorage 已滿或無法寫入時靜默失敗，不影響當次資料顯示
      }
    },
  };
}
