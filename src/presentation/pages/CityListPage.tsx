import { useCallback, useEffect, useMemo } from 'react';
import { useFavoriteCitiesStore } from '../../application/stores/useFavoriteCitiesStore';
import { useWeatherStore } from '../../application/stores/useWeatherStore';
import { CityCard } from '../components/CityCard';
import { AddCityForm } from '../components/AddCityForm';
import { useDragReorder } from '../hooks/useDragReorder';
import type { EffectiveTheme } from '../hooks/useTheme';

interface CityListPageProps {
  effectiveTheme: EffectiveTheme;
  onSelectCity: (cityId: string) => void;
  /** 寬螢幕版面下清單與詳細頁同時可見，需要標示出目前正在看哪一個城市 */
  selectedCityId?: string | null;
}

const EMPTY_ENTRY = { status: 'idle' as const, forecast: null, outfitSuggestion: null, error: null };

/**
 * CityListPage：常用城市清單頁（見 PRD.md 3.1、DESIGN.md 3.1）。
 * 只負責渲染與使用者互動，資料一律來自 Application 層的 store（見 ARCHITECTURE.md 2.1）。
 *
 * 排序：拖曳互動由 useDragReorder 處理（純 UI 關注點），實際的排序規則與持久化
 * 仍由 Domain 的 ManageFavoriteCities.reorder 負責（見 CLAUDE.md 的功能對照表）。
 */
export function CityListPage({ effectiveTheme, onSelectCity, selectedCityId = null }: CityListPageProps) {
  const cities = useFavoriteCitiesStore((s) => s.cities);
  const removeCity = useFavoriteCitiesStore((s) => s.removeCity);
  const reorderCities = useFavoriteCitiesStore((s) => s.reorderCities);
  const entries = useWeatherStore((s) => s.entries);
  const fetchWeather = useWeatherStore((s) => s.fetchWeather);

  const cityIds = useMemo(() => cities.map((c) => c.id), [cities]);
  const citiesById = useMemo(() => new Map(cities.map((c) => [c.id, c])), [cities]);

  const handleReorder = useCallback(
    (orderedIds: string[]) => {
      // 順序沒變就不寫入，避免每次拖曳結束都白寫一次 localStorage
      if (orderedIds.length === cityIds.length && orderedIds.every((id, i) => id === cityIds[i])) return;
      reorderCities(orderedIds);
    },
    [cityIds, reorderCities],
  );

  const { orderedIds, draggingId, onHandlePointerDown, onHandleKeyDown, registerItem } = useDragReorder(
    cityIds,
    handleReorder,
  );

  useEffect(() => {
    for (const city of cities) {
      const entry = entries[city.id];
      if (!entry || entry.status === 'idle') {
        fetchWeather(city);
      }
    }
    // 只依 cities 變化重新檢查，避免 entries 更新造成無限迴圈
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cities]);

  return (
    <div className="city-list-page">
      <AddCityForm />
      <p className="city-list-page__hint">按住左側的 ⠿ 可拖曳調整順序（也可用鍵盤 ↑ ↓）</p>
      <div className="city-list-page__cards">
        {orderedIds.map((cityId) => {
          const city = citiesById.get(cityId);
          if (!city) return null;
          return (
            <div
              key={city.id}
              ref={(element) => registerItem(city.id, element)}
              className={`city-row${draggingId === city.id ? ' city-row--dragging' : ''}${
                selectedCityId === city.id ? ' city-row--selected' : ''
              }`}
            >
              <button
                type="button"
                className="city-row__handle"
                aria-label={`拖曳調整 ${city.nameZh} 的順序，或用上下方向鍵移動`}
                onPointerDown={(event) => onHandlePointerDown(city.id, event)}
                onKeyDown={(event) => onHandleKeyDown(city.id, event)}
              >
                ⠿
              </button>
              <CityCard
                city={city}
                entry={entries[city.id] ?? EMPTY_ENTRY}
                effectiveTheme={effectiveTheme}
                onSelect={onSelectCity}
                onRemove={removeCity}
                canRemove={cities.length > 1}
                selected={selectedCityId === city.id}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
