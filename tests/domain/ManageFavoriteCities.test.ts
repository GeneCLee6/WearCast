import { describe, expect, it } from 'vitest';
import { createManageFavoriteCities, isAtCityLimit } from '../../src/domain/usecases/ManageFavoriteCities';
import type { FavoriteCitiesRepository } from '../../src/domain/interfaces/FavoriteCitiesRepository';
import { DEFAULT_FAVORITE_CITIES, MAX_SAVED_CITIES } from '../../src/shared/constants';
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
    expect(afterAdd.ok).toBe(true);
    expect(afterAdd.cities).toHaveLength(3);

    const afterDuplicateAdd = manager.add(tokyo);
    expect(afterDuplicateAdd.cities).toHaveLength(3);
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
    expect(manager.add(hsinchuFromSearch).cities).toHaveLength(DEFAULT_FAVORITE_CITIES.length);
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
    expect(manager.add(melbourneFlorida).cities).toHaveLength(DEFAULT_FAVORITE_CITIES.length + 1);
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

  describe('the saved-city cap (MAX_SAVED_CITIES)', () => {
    const extraCity = (n: number) =>
      createCity({ nameEn: `City ${n}`, countryEn: 'Testland', latitude: n, longitude: n, sortOrder: n });

    it('adds cities up to the cap, then refuses with a typed limit-reached result', () => {
      const repo = createInMemoryRepository();
      const manager = createManageFavoriteCities(repo);

      for (let n = 1; DEFAULT_FAVORITE_CITIES.length + n <= MAX_SAVED_CITIES; n += 1) {
        expect(manager.add(extraCity(n)).ok).toBe(true);
      }
      expect(manager.list()).toHaveLength(MAX_SAVED_CITIES);

      const refused = manager.add(extraCity(99));
      expect(refused).toEqual({
        ok: false,
        reason: 'limit-reached',
        limit: MAX_SAVED_CITIES,
        cities: expect.any(Array),
      });
      expect(refused.cities).toHaveLength(MAX_SAVED_CITIES);
      expect(manager.list().some((c) => c.nameEn === 'City 99')).toBe(false);
    });

    it('never trims a legacy list that is already over the cap, but refuses to grow it', () => {
      const legacy = [
        ...DEFAULT_FAVORITE_CITIES,
        ...Array.from({ length: MAX_SAVED_CITIES + 1 }, (_, i) => extraCity(i + 1)),
      ];
      const repo = createInMemoryRepository(legacy);
      const manager = createManageFavoriteCities(repo);

      expect(manager.list()).toHaveLength(legacy.length);
      expect(manager.add(extraCity(50)).ok).toBe(false);
      expect(manager.list()).toHaveLength(legacy.length);

      // Removing cities works as usual; adding resumes only once the list is back under the cap
      let cities = manager.list();
      while (isAtCityLimit(cities.length)) cities = manager.remove(cities[cities.length - 1].id);
      expect(manager.add(extraCity(51)).ok).toBe(true);
    });

    it('a re-add of a city already in a full list is not an error', () => {
      const repo = createInMemoryRepository();
      const manager = createManageFavoriteCities(repo, DEFAULT_FAVORITE_CITIES.length);
      expect(manager.add(DEFAULT_FAVORITE_CITIES[0]).ok).toBe(true);
    });
  });
});
