import { useEffect } from 'react';
import { useFavoriteCitiesStore } from '../../application/stores/useFavoriteCitiesStore';
import { useWeatherStore } from '../../application/stores/useWeatherStore';
import { CityCard } from '../components/CityCard';
import { AddCityForm } from '../components/AddCityForm';
import type { EffectiveTheme } from '../hooks/useTheme';

interface CityListPageProps {
  effectiveTheme: EffectiveTheme;
  onSelectCity: (cityId: string) => void;
}

const EMPTY_ENTRY = { status: 'idle' as const, forecast: null, outfitSuggestion: null, error: null };

/**
 * CityListPage：常用城市清單頁（見 PRD.md 3.1、DESIGN.md 3.1）。
 * 只負責渲染與使用者互動，資料一律來自 Application 層的 store（見 ARCHITECTURE.md 2.1）。
 */
export function CityListPage({ effectiveTheme, onSelectCity }: CityListPageProps) {
  const cities = useFavoriteCitiesStore((s) => s.cities);
  const removeCity = useFavoriteCitiesStore((s) => s.removeCity);
  const entries = useWeatherStore((s) => s.entries);
  const fetchWeather = useWeatherStore((s) => s.fetchWeather);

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
      <div className="city-list-page__cards">
        {cities.map((city) => (
          <CityCard
            key={city.id}
            city={city}
            entry={entries[city.id] ?? EMPTY_ENTRY}
            effectiveTheme={effectiveTheme}
            onSelect={onSelectCity}
            onRemove={removeCity}
            canRemove={cities.length > 1}
          />
        ))}
      </div>
    </div>
  );
}
