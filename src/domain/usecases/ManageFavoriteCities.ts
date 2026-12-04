import type { City } from '../entities/City';
import type { FavoriteCitiesRepository } from '../interfaces/FavoriteCitiesRepository';
import { MAX_SAVED_CITIES } from '../../shared/constants';

/**
 * The outcome of adding a city. Refusal is a typed result rather than a silent no-op or an exception,
 * so every caller has to decide what to tell the user.
 */
export type AddCityResult =
  | { ok: true; cities: City[] }
  | { ok: false; reason: 'limit-reached'; limit: number; cities: City[] };

/**
 * Whether the list is at (or, for legacy data saved before the cap existed, over) the limit.
 * Over-limit lists are never trimmed: nothing the user saved is deleted, adding is simply refused
 * until they remove enough cities to get back under the cap.
 */
export function isAtCityLimit(count: number, limit: number = MAX_SAVED_CITIES): boolean {
  return count >= limit;
}

/**
 * ManageFavoriteCities: add, remove and reorder the saved-city list.
 * It calls the Domain-declared persistence interface (FavoriteCitiesRepository) and never touches
 * localStorage directly (DIP).
 *
 * Two core product rules (see CLAUDE.md): the list always keeps at least one city, so removal can
 * never empty it; and it holds at most MAX_SAVED_CITIES, so adding is refused once it is full.
 */
export function createManageFavoriteCities(repository: FavoriteCitiesRepository, limit: number = MAX_SAVED_CITIES) {
  function list(): City[] {
    return [...repository.load()].sort((a, b) => a.sortOrder - b.sortOrder);
  }

  function add(city: City): AddCityResult {
    const current = repository.load();
    if (current.some((c) => c.id === city.id)) {
      return { ok: true, cities: current }; // Already present, so nothing is added
    }
    // The saved-city cap (MAX_SAVED_CITIES) is a domain rule: the UI disables adding when full,
    // but any other path that reaches here is refused too, never silently
    if (isAtCityLimit(current.length, limit)) {
      return { ok: false, reason: 'limit-reached', limit, cities: current };
    }
    const nextSortOrder = current.length > 0 ? Math.max(...current.map((c) => c.sortOrder)) + 1 : 0;
    const updated = [...current, { ...city, sortOrder: nextSortOrder }];
    repository.save(updated);
    return { ok: true, cities: updated };
  }

  function remove(cityId: string): City[] {
    const current = repository.load();
    if (current.length <= 1) {
      // Keep at least one city so the list is never empty (PRD.md 3.1, CLAUDE.md core points)
      return current;
    }
    const updated = current.filter((c) => c.id !== cityId);
    repository.save(updated);
    return updated;
  }

  function reorder(orderedCityIds: string[]): City[] {
    const current = repository.load();
    const byId = new Map(current.map((c) => [c.id, c]));
    const updated = orderedCityIds
      .map((id, index) => {
        const city = byId.get(id);
        return city ? { ...city, sortOrder: index } : undefined;
      })
      .filter((c): c is City => c !== undefined);

    // If the supplied id list omits any city, append it rather than losing it
    const missing = current.filter((c) => !orderedCityIds.includes(c.id));
    const result = [...updated, ...missing.map((c, i) => ({ ...c, sortOrder: updated.length + i }))];
    repository.save(result);
    return result;
  }

  return { list, add, remove, reorder };
}
