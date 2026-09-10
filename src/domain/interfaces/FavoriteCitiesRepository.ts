import type { City } from '../entities/City';

/**
 * FavoriteCitiesRepository: reading and writing the saved-city list (ISP: list persistence only,
 * separate from WeatherCache).
 * Implemented in the Data layer by LocalStorageFavoriteCitiesRepository.
 */
export interface FavoriteCitiesRepository {
  load(): City[];
  save(cities: City[]): void;
}
