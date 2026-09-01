import type { City } from '../../domain/entities/City';
import type { FavoriteCitiesRepository } from '../../domain/interfaces/FavoriteCitiesRepository';
import { DEFAULT_FAVORITE_CITIES, STORAGE_KEYS } from '../../shared/constants';

/**
 * LocalStorageFavoriteCitiesRepository：以 localStorage 實作 FavoriteCitiesRepository。
 * 只管常用城市清單的讀寫，與 LocalStorageWeatherCache 分開（ISP，見 RULES.md 1.4），
 * 即使兩者現階段都用 localStorage 實作。
 */
export function createLocalStorageFavoriteCitiesRepository(
  storage: Storage = window.localStorage,
): FavoriteCitiesRepository {
  return {
    load(): City[] {
      try {
        const raw = storage.getItem(STORAGE_KEYS.favoriteCities);
        if (!raw) return DEFAULT_FAVORITE_CITIES;
        const parsed = JSON.parse(raw) as City[];
        if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_FAVORITE_CITIES;
        return parsed;
      } catch {
        return DEFAULT_FAVORITE_CITIES;
      }
    },
    save(cities: City[]): void {
      try {
        storage.setItem(STORAGE_KEYS.favoriteCities, JSON.stringify(cities));
      } catch {
        // 寫入失敗時靜默忽略，不中斷使用者操作
      }
    },
  };
}
