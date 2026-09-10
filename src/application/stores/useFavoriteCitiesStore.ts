import { create } from 'zustand';
import type { City } from '../../domain/entities/City';
import { createManageFavoriteCities } from '../../domain/usecases/ManageFavoriteCities';
import { createLocalStorageFavoriteCitiesRepository } from '../../data/repositories/LocalStorageFavoriteCitiesRepository';

/**
 * useFavoriteCitiesStore: Application-layer state for the saved-city list.
 * It never calls an API or touches localStorage directly, going through the Domain use case
 * ManageFavoriteCities instead (ARCHITECTURE.md 2.2).
 */

const repository = createLocalStorageFavoriteCitiesRepository();
const manageFavoriteCities = createManageFavoriteCities(repository);

interface FavoriteCitiesState {
  cities: City[];
  addCity: (city: City) => void;
  removeCity: (cityId: string) => void;
  reorderCities: (orderedCityIds: string[]) => void;
}

export const useFavoriteCitiesStore = create<FavoriteCitiesState>((set) => ({
  cities: manageFavoriteCities.list(),
  addCity: (city) => set({ cities: manageFavoriteCities.add(city) }),
  removeCity: (cityId) => set({ cities: manageFavoriteCities.remove(cityId) }),
  reorderCities: (orderedCityIds) => set({ cities: manageFavoriteCities.reorder(orderedCityIds) }),
}));
