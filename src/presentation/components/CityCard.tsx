import type { City } from '../../domain/entities/City';
import type { WeatherEntry } from '../../application/stores/useWeatherStore';
import type { EffectiveTheme } from '../hooks/useTheme';
import { formatTemperature } from '../../shared/temperature';
import { conditionGradientClass } from '../weatherVisuals';
import { useTemperatureUnit } from '../hooks/useTemperatureUnit';
import { WeatherIcon } from './WeatherIcon';

interface CityCardProps {
  city: City;
  entry: WeatherEntry;
  effectiveTheme: EffectiveTheme;
  onSelect: (cityId: string) => void;
  onRemove: (cityId: string) => void;
  canRemove: boolean;
  /** 寬螢幕版面下，這張卡片是否為目前正在檢視的城市 */
  selected?: boolean;
}

/**
 * CityCard：城市清單頁的卡片，只負責把已經算好的資料畫出來（不含穿搭/天氣判斷邏輯，見 RULES.md 1.1）。
 * 依 DESIGN.md 5：Dark Mode 下一律套用夜間漸層，不因天氣狀況混用其他漸層。
 */
export function CityCard({ city, entry, effectiveTheme, onSelect, onRemove, canRemove, selected = false }: CityCardProps) {
  const unit = useTemperatureUnit((s) => s.unit);
  const gradientClass =
    effectiveTheme === 'dark' ? 'gradient-night' : entry.forecast ? conditionGradientClass(entry.forecast.current.condition) : 'gradient-cloudy';

  return (
    <div className={`city-card ${gradientClass}${selected ? ' city-card--selected' : ''}`}>
      <button
        type="button"
        className="city-card__main"
        onClick={() => onSelect(city.id)}
        aria-label={`查看 ${city.nameZh} 詳細預報`}
        aria-current={selected ? 'page' : undefined}
      >
        <div className="city-card__name">
          <span className="city-card__name-zh">{city.nameZh}</span>
          <span className="city-card__name-en">{city.nameEn}</span>
        </div>

        {entry.status === 'loading' && <div className="city-card__status">載入中…</div>}
        {entry.status === 'error' && (
          <div className="city-card__status city-card__status--error">
            無法取得天氣資料{entry.error ? `：${entry.error}` : ''}
          </div>
        )}
        {entry.forecast && (
          <div className="city-card__weather">
            <WeatherIcon condition={entry.forecast.current.condition} size={32} />
            <span className="city-card__temp">{formatTemperature(entry.forecast.current.temperatureC, unit)}</span>
          </div>
        )}
        {entry.status === 'stale' && <div className="city-card__status">資料可能非最新</div>}
      </button>
      {canRemove && (
        <button
          type="button"
          className="city-card__remove"
          aria-label={`刪除 ${city.nameZh}`}
          onClick={() => onRemove(city.id)}
        >
          ✕
        </button>
      )}
    </div>
  );
}
