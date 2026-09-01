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
  it('list 依 sortOrder 排序回傳城市', () => {
    const repo = createInMemoryRepository();
    const manager = createManageFavoriteCities(repo);
    const cities = manager.list();
    expect(cities[0].nameEn).toBe('Hsinchu');
    expect(cities[1].nameEn).toBe('Melbourne');
  });

  it('刪除城市直到只剩一個時，不可再刪除（核心賣點：清單至少保留 1 個城市）', () => {
    const repo = createInMemoryRepository();
    const manager = createManageFavoriteCities(repo);

    const afterFirstRemoval = manager.remove(DEFAULT_FAVORITE_CITIES[0].id);
    expect(afterFirstRemoval).toHaveLength(1);

    const afterSecondAttempt = manager.remove(afterFirstRemoval[0].id);
    expect(afterSecondAttempt).toHaveLength(1);
    expect(afterSecondAttempt[0].id).toBe(afterFirstRemoval[0].id);
  });

  it('新增城市會附加到清單尾端且不重複加入相同 id', () => {
    const repo = createInMemoryRepository();
    const manager = createManageFavoriteCities(repo);

    const tokyo = createCity({
      nameZh: '東京',
      nameEn: 'Tokyo',
      countryZh: '日本',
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

  it('reorder 依傳入的 id 順序重新排序 sortOrder', () => {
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
