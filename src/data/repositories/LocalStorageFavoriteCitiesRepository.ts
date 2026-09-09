import type { City } from '../../domain/entities/City';
import type { FavoriteCitiesRepository } from '../../domain/interfaces/FavoriteCitiesRepository';
import { DEFAULT_FAVORITE_CITIES, STORAGE_KEYS } from '../../shared/constants';

/**
 * LocalStorageFavoriteCitiesRepository: the FavoriteCitiesRepository interface backed by
 * localStorage. It handles only the saved-city list and stays separate from LocalStorageWeatherCache
 * (ISP, RULES.md 1.4), even though both happen to use localStorage today.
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
        // Ignore write failures silently rather than interrupting what the user is doing
      }
    },
  };
}
