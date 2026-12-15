import type { ReactNode } from 'react';
import { Droplets, Gauge, Sunrise, Sunset, Thermometer, Umbrella, Wind } from 'lucide-react';
import type { CurrentWeather } from '../../domain/entities/WeatherForecast';
import { formatClockTime } from '../../shared/dateFormat';
import { formatTemperature } from '../../shared/temperature';
import { useTemperatureUnit } from '../hooks/useTemperatureUnit';
import { useStrings } from '../hooks/useLocale';

interface ConditionStatsProps {
  current: CurrentWeather;
  /**
   * The city's UTC offset, so sunrise and sunset read in that city's local time.
   * Without it a viewer in Taipei would see Melbourne's 06:30 sunrise rendered as 04:30.
   */
  utcOffsetSeconds?: number;
}

interface StatTile {
  key: string;
  icon: ReactNode;
  label: string;
  value: string;
  /** Secondary note, such as the qualitative band for a UV index */
  note?: string;
}

/**
 * The today's-conditions tile grid. A pure presentation component (SRP, RULES.md 1.1).
 *
 * Only fields the provider actually supplied are shown: an undefined field omits its whole tile
 * rather than rendering "--" or a placeholder value, matching the LSP rule that missing means
 * missing. So the UV tile is absent on the OpenWeatherMap free tier and present on WeatherAPI.com.
 */
export function ConditionStats({ current, utcOffsetSeconds }: ConditionStatsProps) {
  const strings = useStrings();
  const unit = useTemperatureUnit((s) => s.unit);
  const tiles: StatTile[] = [];

  if (current.feelsLikeC !== undefined) {
    tiles.push({
      key: 'feels-like',
      icon: <Thermometer size={18} aria-hidden="true" />,
      label: strings.today.feelsLike,
      value: formatTemperature(current.feelsLikeC, unit),
    });
  }

  if (current.humidity !== undefined) {
    tiles.push({
      key: 'humidity',
      icon: <Droplets size={18} aria-hidden="true" />,
      label: strings.today.humidity,
      value: `${Math.round(current.humidity)}%`,
    });
  }

  if (current.windSpeedMs !== undefined) {
    tiles.push({
      key: 'wind',
      icon: <Wind size={18} aria-hidden="true" />,
      label: strings.today.wind,
      value: `${Math.round(current.windSpeedMs * 10) / 10} ${strings.units.metresPerSecond}`,
    });
  }

  if (current.uvIndex !== undefined) {
    tiles.push({
      key: 'uv',
      icon: <Umbrella size={18} aria-hidden="true" />,
      label: strings.today.uvIndex,
      value: String(Math.round(current.uvIndex)),
      note: strings.today.uvBand(current.uvIndex),
    });
  }

  if (current.precipitationProbability !== undefined) {
    tiles.push({
      key: 'pop',
      icon: <Umbrella size={18} aria-hidden="true" />,
      label: strings.today.precipitation,
      value: `${Math.round(current.precipitationProbability)}%`,
    });
  }

  if (current.pressureHpa !== undefined) {
    tiles.push({
      key: 'pressure',
      icon: <Gauge size={18} aria-hidden="true" />,
      label: strings.today.pressure,
      value: `${Math.round(current.pressureHpa)} ${strings.units.hectopascal}`,
    });
  }

  if (current.sunrise !== undefined) {
    tiles.push({
      key: 'sunrise',
      icon: <Sunrise size={18} aria-hidden="true" />,
      label: strings.today.sunrise,
      value: formatClockTime(current.sunrise, utcOffsetSeconds),
    });
  }

  if (current.sunset !== undefined) {
    tiles.push({
      key: 'sunset',
      icon: <Sunset size={18} aria-hidden="true" />,
      label: strings.today.sunset,
      value: formatClockTime(current.sunset, utcOffsetSeconds),
    });
  }

  if (tiles.length === 0) return null;

  return (
    <ul className="stats">
      {tiles.map((tile) => (
        <li key={tile.key} className="stats__tile">
          <span className="stats__icon">{tile.icon}</span>
          <span className="stats__label">{tile.label}</span>
          <span className="stats__value temp">{tile.value}</span>
          {tile.note && <span className="stats__note">{tile.note}</span>}
        </li>
      ))}
    </ul>
  );
}
