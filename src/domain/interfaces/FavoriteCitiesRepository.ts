import type { City } from '../entities/City';

/**
 * FavoriteCitiesRepository：常用城市清單的讀寫介面（ISP：只管清單持久化，與 WeatherCache 分開）。
 * 由 Data 層的 LocalStorageFavoriteCitiesRepository 實作。
 */
export interface FavoriteCitiesRepository {
  load(): City[];
  save(cities: City[]): void;
}
