import type { City } from '../entities/City';
import type { FavoriteCitiesRepository } from '../interfaces/FavoriteCitiesRepository';

/**
 * ManageFavoriteCities: add, remove and reorder the saved-city list.
 * It calls the Domain-declared persistence interface (FavoriteCitiesRepository) and never touches
 * localStorage directly (DIP).
 *
 * A core product rule (see CLAUDE.md): the list always keeps at least one city, so removal can
 * never empty it.
 */
export function createManageFavoriteCities(repository: FavoriteCitiesRepository) {
  function list(): City[] {
    return [...repository.load()].sort((a, b) => a.sortOrder - b.sortOrder);
  }

  function add(city: City): City[] {
    const current = repository.load();
    if (current.some((c) => c.id === city.id)) {
      return current; // Already present, so nothing is added
    }
    const nextSortOrder = current.length > 0 ? Math.max(...current.map((c) => c.sortOrder)) + 1 : 0;
    const updated = [...current, { ...city, sortOrder: nextSortOrder }];
    repository.save(updated);
    return updated;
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
