import type { HourlyForecast } from '../../domain/entities/WeatherForecast';
import { formatHour } from '../../shared/dateFormat';
import { formatTemperature } from '../../shared/temperature';
import { useTemperatureUnit } from '../hooks/useTemperatureUnit';
import { WeatherIcon } from './WeatherIcon';
import { useLocale } from '../hooks/useLocale';

interface HourlyStripProps {
  hourly: HourlyForecast[];
  /**
   * The instant this forecast was fetched, used to decide which slot is labelled "Now".
   * Passed in rather than read from Date.now() during render: calling an impure function while
   * rendering makes the output depend on when React happens to re-run the component.
   */
  now: number;
  /** The city's UTC offset, so the hour labels read in that city's local time rather than the viewer's */
  utcOffsetSeconds?: number;
}

/**
 * The horizontally scrolling hourly forecast. A pure presentation component.
 *
 * The data is genuine: OpenWeatherMap's free forecast endpoint is natively one entry per three
 * hours, and WeatherAPI.com's free tier carries hourly data too (see buildHourly in both adapters).
 * A provider without hourly data returns an empty array, and this whole section is then hidden
 * rather than filled with invented entries.
 */
/**
 * How many entries the strip shows. The Domain now carries every available hour so the day
 * drill-down can slice by date, which makes "how much fits in a strip" a presentation decision
 * rather than a data one.
 */
const STRIP_ENTRIES = 24;

export function HourlyStrip({ hourly, now, utcOffsetSeconds }: HourlyStripProps) {
  const locale = useLocale((s) => s.locale);
  const unit = useTemperatureUnit((s) => s.unit);

  if (hourly.length === 0) return null;
  const visible = hourly.slice(0, STRIP_ENTRIES);

  return (
    <ol className="hourly">
      {visible.map((hour, index) => (
        <li key={hour.time} className={`hourly__item${index === 0 ? ' hourly__item--now' : ''}`}>
          <span className="hourly__time" data-numeric>
            {formatHour(hour.time, now, utcOffsetSeconds, locale)}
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
