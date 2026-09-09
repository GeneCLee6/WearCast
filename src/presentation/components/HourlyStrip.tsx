import type { HourlyForecast } from '../../domain/entities/WeatherForecast';
import { formatHour } from '../../shared/dateFormat';
import { formatTemperature } from '../../shared/temperature';
import { useTemperatureUnit } from '../hooks/useTemperatureUnit';
import { WeatherIcon } from './WeatherIcon';

interface HourlyStripProps {
  hourly: HourlyForecast[];
}

/**
 * The horizontally scrolling hourly forecast. A pure presentation component.
 *
 * The data is genuine: OpenWeatherMap's free forecast endpoint is natively one entry per three
 * hours, and WeatherAPI.com's free tier carries hourly data too (see buildHourly in both adapters).
 * A provider without hourly data returns an empty array, and this whole section is then hidden
 * rather than filled with invented entries.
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
