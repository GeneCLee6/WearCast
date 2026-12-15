import { X } from 'lucide-react';
import type { City } from '../../domain/entities/City';
import type { WeatherEntry } from '../../application/stores/useWeatherStore';
import type { EffectiveTheme } from '../hooks/useTheme';
import { formatTemperature } from '../../shared/temperature';
import { conditionGradientClass } from '../weatherVisuals';
import { WeatherIcon } from './WeatherIcon';
import { useTemperatureUnit } from '../hooks/useTemperatureUnit';
import { useStrings } from '../hooks/useLocale';

interface CityCardProps {
  city: City;
  entry: WeatherEntry;
  effectiveTheme: EffectiveTheme;
  onSelect: (cityId: string) => void;
  onRemove: (cityId: string) => void;
  canRemove: boolean;
  /** Whether this card is the city currently being viewed, on wide screens */
  selected?: boolean;
}

/**
 * CityCard: a card in the saved-city list. It renders already-computed data and contains no weather
 * or outfit logic of its own (RULES.md 1.1).
 * Per DESIGN.md 5, dark mode always uses the night palette rather than mixing in condition
 * gradients.
 */
export function CityCard({
  city,
  entry,
  effectiveTheme,
  onSelect,
  onRemove,
  canRemove,
  selected = false,
}: CityCardProps) {
  const strings = useStrings();
  const unit = useTemperatureUnit((s) => s.unit);
  const gradientClass =
    effectiveTheme === 'dark'
      ? 'gradient-night'
      : entry.forecast
        ? conditionGradientClass(entry.forecast.current.condition)
        : 'gradient-cloudy';

  const isLoading = entry.status === 'loading' || entry.status === 'idle';

  return (
    <div className={`city-card ${gradientClass}${selected ? ' city-card--selected' : ''}`}>
      <button
        type="button"
        className="city-card__main"
        onClick={() => onSelect(city.id)}
        aria-label={strings.cityList.viewCityLabel(city.nameEn)}
        aria-current={selected ? 'page' : undefined}
      >
        <span className="city-card__name">{city.nameEn}</span>
        <span className="city-card__country">{city.countryEn}</span>

        {isLoading && (
          <span className="city-card__readout" aria-hidden="true">
            <span className="skeleton skeleton--icon skeleton--on-weather" />
            <span className="skeleton skeleton--temp skeleton--on-weather" />
          </span>
        )}

        {entry.status === 'error' && <span className="city-card__status">{strings.detail.error}</span>}

        {entry.forecast && !isLoading && (
          <span className="city-card__readout">
            <WeatherIcon condition={entry.forecast.current.condition} size={44} decorative />
            <span className="city-card__temp temp">
              {formatTemperature(entry.forecast.current.temperatureC, unit)}
            </span>
          </span>
        )}

        {entry.forecast && !isLoading && (
          <span className="city-card__condition">{strings.translate.conditionText(entry.forecast.current.conditionText, entry.forecast.current.condition)}</span>
        )}

        {entry.status === 'stale' && <span className="city-card__status">{strings.detail.stale}</span>}
      </button>

      {canRemove && (
        <button
          type="button"
          className="city-card__remove"
          aria-label={strings.cityList.removeCityLabel(city.nameEn)}
          onClick={() => onRemove(city.id)}
        >
          <X size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
