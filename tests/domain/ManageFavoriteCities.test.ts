import { describe, expect, it } from 'vitest';
import { createManageFavoriteCities } from '../../src/domain/usecases/ManageFavoriteCities';
import type { FavoriteCitiesRepository } from '../../src/domain/interfaces/FavoriteCitiesRepository';
import { DEFAULT_FAVORITE_CITIES } from '../../src/shared/constants';
import { createCity } from '../../src/domain/entities/City';

function createInMemoryRepository(initial = DEFAULT_FAVORITE_CITIES): FavoriteCitiesRepository {
  let cities = [...initial];
  return {
    load: () => cities,
    save: (next) => {
      cities = next;
    },
  };
}

describe('ManageFavoriteCities', () => {
  it('list returns cities ordered by sortOrder', () => {
    const repo = createInMemoryRepository();
    const manager = createManageFavoriteCities(repo);
    const cities = manager.list();
    expect(cities[0].nameEn).toBe('Hsinchu');
    expect(cities[1].nameEn).toBe('Melbourne');
  });

  it('refuses to remove the last remaining city (a core rule: the list never empties)', () => {
    const repo = createInMemoryRepository();
    const manager = createManageFavoriteCities(repo);

    const afterFirstRemoval = manager.remove(DEFAULT_FAVORITE_CITIES[0].id);
    expect(afterFirstRemoval).toHaveLength(1);

    const afterSecondAttempt = manager.remove(afterFirstRemoval[0].id);
    expect(afterSecondAttempt).toHaveLength(1);
    expect(afterSecondAttempt[0].id).toBe(afterFirstRemoval[0].id);
  });

  it('appends a new city and never adds the same id twice', () => {
    const repo = createInMemoryRepository();
    const manager = createManageFavoriteCities(repo);

    const tokyo = createCity({
      nameEn: 'Tokyo',
      countryEn: 'Japan',
      latitude: 35.6762,
      longitude: 139.6503,
      sortOrder: 0,
    });

    const afterAdd = manager.add(tokyo);
    expect(afterAdd).toHaveLength(3);

    const afterDuplicateAdd = manager.add(tokyo);
    expect(afterDuplicateAdd).toHaveLength(3);
  });

  it('searching for a city already in the list does not add a duplicate', () => {
    // Regression test. The built-in Hsinchu default sits at 24.8138,120.9675, but the geocoding API
    // answers 24.8066,120.9687 for the search "Hsinchu" - about 800 m away. When ids carried four
    // decimal places those were two different ids, so adding the search result produced a second
    // Hsinchu card. Ids are now rounded to ~1.1 km, which collapses them onto the same place.
    const repo = createInMemoryRepository();
    const manager = createManageFavoriteCities(repo);

    const hsinchuFromSearch = createCity({
      nameEn: 'Hsinchu',
      countryEn: 'Taiwan',
      latitude: 24.8066,
      longitude: 120.9687,
      sortOrder: 0,
    });

    expect(hsinchuFromSearch.id).toBe(DEFAULT_FAVORITE_CITIES[0].id);
    expect(manager.add(hsinchuFromSearch)).toHaveLength(DEFAULT_FAVORITE_CITIES.length);
  });

  it('keeps genuinely different cities apart despite the coarser id', () => {
    // The rounding must not be so aggressive that distinct places collide. Melbourne (Australia) and
    // Melbourne (Florida) share a name but are on opposite sides of the planet.
    const repo = createInMemoryRepository();
    const manager = createManageFavoriteCities(repo);

    const melbourneFlorida = createCity({
      nameEn: 'Melbourne',
      countryEn: 'United States',
      latitude: 28.0785,
      longitude: -80.6078,
      sortOrder: 0,
    });

    expect(melbourneFlorida.id).not.toBe(DEFAULT_FAVORITE_CITIES[1].id);
    expect(manager.add(melbourneFlorida)).toHaveLength(DEFAULT_FAVORITE_CITIES.length + 1);
  });

  it('reorder rewrites sortOrder to match the id order it is given', () => {
    const repo = createInMemoryRepository();
    const manager = createManageFavoriteCities(repo);
    const [hsinchu, melbourne] = DEFAULT_FAVORITE_CITIES;

    const reordered = manager.reorder([melbourne.id, hsinchu.id]);
    expect(reordered[0].id).toBe(melbourne.id);
    expect(reordered[0].sortOrder).toBe(0);
    expect(reordered[1].id).toBe(hsinchu.id);
    expect(reordered[1].sortOrder).toBe(1);
  });
});
