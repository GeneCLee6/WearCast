import { useCallback, useEffect, useMemo } from 'react';
import { useFavoriteCitiesStore } from '../../application/stores/useFavoriteCitiesStore';
import { useWeatherStore } from '../../application/stores/useWeatherStore';
import { CityCard } from '../components/CityCard';
import { AddCityForm } from '../components/AddCityForm';
import { useDragReorder } from '../hooks/useDragReorder';
import type { EffectiveTheme } from '../hooks/useTheme';
import { strings } from '../strings';

interface CityListPageProps {
  effectiveTheme: EffectiveTheme;
  onSelectCity: (cityId: string) => void;
  /** On wide screens the list and detail are both visible, so the current city must be marked */
  selectedCityId?: string | null;
}

const EMPTY_ENTRY = { status: 'idle' as const, forecast: null, outfitSuggestion: null, error: null };

/**
 * CityListPage: the saved-city list (PRD.md 3.1, DESIGN.md 3.1).
 * Rendering and interaction only; all data comes from Application-layer stores (ARCHITECTURE.md 2.1).
 *
 * Ordering: the drag interaction lives in useDragReorder (a pure UI concern), while the ordering
 * rules and persistence stay in the Domain use case ManageFavoriteCities.reorder (see the feature
 * table in CLAUDE.md).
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
      // Skip the write when the order is unchanged, so a drag that lands where it started does not
      // touch localStorage
      if (orderedIds.length === cityIds.length && orderedIds.every((id, i) => id === cityIds[i])) return;
      reorderCities(orderedIds);
    },
    [cityIds, reorderCities],
  );

  const { orderedIds, draggingId, landedId, onCardPointerDown, onCardClickCapture, onCardKeyDown, registerItem } =
    useDragReorder(cityIds, handleReorder);

  useEffect(() => {
    for (const city of cities) {
      const entry = entries[city.id];
      if (!entry || entry.status === 'idle') {
        fetchWeather(city);
      }
    }
    // Re-check only when cities change; depending on entries would loop forever
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cities]);

  return (
    <div className="city-list">
      <AddCityForm />

      <div className="city-list__heading">
        <h2 className="city-list__title">{strings.cityList.sectionLabel}</h2>
        <p className="city-list__hint">{strings.cityList.dragHint}</p>
      </div>

      <div className="city-list__cards">
        {orderedIds.map((cityId) => {
          const city = citiesById.get(cityId);
          if (!city) return null;

          const rowClass = [
            'city-row',
            draggingId === city.id ? 'city-row--dragging' : '',
            landedId === city.id ? 'city-row--landed' : '',
            selectedCityId === city.id ? 'city-row--selected' : '',
          ]
            .filter(Boolean)
            .join(' ');

          return (
            // The whole card is the drag target: tap to open, press and hold to drag
            // (see useDragReorder)
            <div
              key={city.id}
              ref={(element) => registerItem(city.id, element)}
              className={rowClass}
              onPointerDown={(event) => onCardPointerDown(city.id, event)}
              onClickCapture={onCardClickCapture}
              onKeyDown={(event) => onCardKeyDown(city.id, event)}
            >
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

      <p className="city-list__footer">{strings.cityList.footerNote}</p>
    </div>
  );
}
