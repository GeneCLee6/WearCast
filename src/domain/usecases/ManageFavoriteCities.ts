import type { City } from '../entities/City';
import type { FavoriteCitiesRepository } from '../interfaces/FavoriteCitiesRepository';

/**
 * ManageFavoriteCities：新增/刪除/排序常用城市清單的邏輯。
 * 呼叫 Domain 定義的持久化介面（FavoriteCitiesRepository），不直接碰 localStorage（DIP）。
 *
 * 核心賣點規則（見 CLAUDE.md）：清單至少要保留 1 個城市，刪除操作不可讓清單清空到 0 個。
 */
export function createManageFavoriteCities(repository: FavoriteCitiesRepository) {
  function list(): City[] {
    return [...repository.load()].sort((a, b) => a.sortOrder - b.sortOrder);
  }

  function add(city: City): City[] {
    const current = repository.load();
    if (current.some((c) => c.id === city.id)) {
      return current; // 已存在，不重複加入
    }
    const nextSortOrder = current.length > 0 ? Math.max(...current.map((c) => c.sortOrder)) + 1 : 0;
    const updated = [...current, { ...city, sortOrder: nextSortOrder }];
    repository.save(updated);
    return updated;
  }

  function remove(cityId: string): City[] {
    const current = repository.load();
    if (current.length <= 1) {
      // 清單需保留至少 1 個城市，避免空清單（PRD.md 3.1 / CLAUDE.md 核心賣點）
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

    // 若傳入的 id 清單漏掉了某些城市，補在最後，避免資料遺失
    const missing = current.filter((c) => !orderedCityIds.includes(c.id));
    const result = [...updated, ...missing.map((c, i) => ({ ...c, sortOrder: updated.length + i }))];
    repository.save(result);
    return result;
  }

  return { list, add, remove, reorder };
}
