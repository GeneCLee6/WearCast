import { create } from 'zustand';
import type { City } from '../../domain/entities/City';
import { createManageFavoriteCities } from '../../domain/usecases/ManageFavoriteCities';
import { createLocalStorageFavoriteCitiesRepository } from '../../data/repositories/LocalStorageFavoriteCitiesRepository';

/**
 * useFavoriteCitiesStore：常用城市清單的 Application 層狀態。
 * 不直接呼叫 API 或操作 localStorage，一律透過 Domain 層的 ManageFavoriteCities 用例（見 ARCHITECTURE.md 2.2）。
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
