import { create } from 'zustand';
import type { City } from '../../domain/entities/City';
import { createManageFavoriteCities, type AddCityResult } from '../../domain/usecases/ManageFavoriteCities';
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
  /** Returns the domain result, so the caller can explain a refusal (the list is full) */
  addCity: (city: City) => AddCityResult;
  removeCity: (cityId: string) => void;
  reorderCities: (orderedCityIds: string[]) => void;
}

export const useFavoriteCitiesStore = create<FavoriteCitiesState>((set) => ({
  cities: manageFavoriteCities.list(),
  addCity: (city) => {
    const result = manageFavoriteCities.add(city);
    set({ cities: result.cities });
    return result;
  },
  removeCity: (cityId) => set({ cities: manageFavoriteCities.remove(cityId) }),
  reorderCities: (orderedCityIds) => set({ cities: manageFavoriteCities.reorder(orderedCityIds) }),
}));
