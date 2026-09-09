import type { ReactNode } from 'react';
import { Droplets, Gauge, Sunrise, Sunset, Thermometer, Umbrella, Wind } from 'lucide-react';
import type { CurrentWeather } from '../../domain/entities/WeatherForecast';
import { formatClockTime } from '../../shared/dateFormat';
import { formatTemperature } from '../../shared/temperature';
import { useTemperatureUnit } from '../hooks/useTemperatureUnit';
import { describeUvIndex, strings } from '../strings';

interface ConditionStatsProps {
  current: CurrentWeather;
}

interface StatTile {
  key: string;
  icon: ReactNode;
  label: string;
  value: string;
  /** 次要說明，例如 UV 指數的定性描述 */
  note?: string;
}

/**
 * 「今日詳細數據」磚牆。純呈現元件（見 RULES.md 1.1 SRP）。
 *
 * 只顯示供應商真的有給的欄位：任何 undefined 的欄位會整塊不出現，
 * 而不是顯示 "--" 或塞預設值（呼應 LSP 對「缺就是缺」的要求）。
 * 因此在 OpenWeatherMap 免費方案下 UV 磚不會出現，換成 WeatherAPI.com 則會。
 */
export function ConditionStats({ current }: ConditionStatsProps) {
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
      note: describeUvIndex(current.uvIndex),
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
      value: formatClockTime(current.sunrise),
    });
  }

  if (current.sunset !== undefined) {
    tiles.push({
      key: 'sunset',
      icon: <Sunset size={18} aria-hidden="true" />,
      label: strings.today.sunset,
      value: formatClockTime(current.sunset),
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
