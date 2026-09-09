import type { HourlyForecast } from '../../domain/entities/WeatherForecast';
import { formatHour } from '../../shared/dateFormat';
import { formatTemperature } from '../../shared/temperature';
import { useTemperatureUnit } from '../hooks/useTemperatureUnit';
import { WeatherIcon } from './WeatherIcon';

interface HourlyStripProps {
  hourly: HourlyForecast[];
}

/**
 * 逐時預報橫向列表。純呈現元件。
 *
 * 資料來源是真實的：OpenWeatherMap 免費 forecast 端點本來就是「每 3 小時一筆」，
 * WeatherAPI.com 免費方案也有逐時資料（見兩個 Adapter 的 buildHourly）。
 * 供應商若沒有逐時資料會回傳空陣列，此時整個區塊不顯示，而不是塞假資料。
 */
export function HourlyStrip({ hourly }: HourlyStripProps) {
  const unit = useTemperatureUnit((s) => s.unit);

  if (hourly.length === 0) return null;

  return (
    <ol className="hourly">
      {hourly.map((hour, index) => (
        <li key={hour.time} className={`hourly__item${index === 0 ? ' hourly__item--now' : ''}`}>
          <span className="hourly__time" data-numeric>
            {formatHour(hour.time)}
          </span>
          <WeatherIcon condition={hour.condition} size={32} decorative />
          <span className="hourly__temp temp">{formatTemperature(hour.temperatureC, unit)}</span>
          {hour.precipitationProbability !== undefined && hour.precipitationProbability > 0 && (
            <span className="hourly__pop" data-numeric>
              {hour.precipitationProbability}%
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}
