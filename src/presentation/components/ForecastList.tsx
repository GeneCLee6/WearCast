import type { DailyForecast } from '../../domain/entities/WeatherForecast';
import { formatMonthDay, formatWeekday } from '../../shared/dateFormat';
import { formatTemperature } from '../../shared/temperature';
import { WeatherIcon } from './WeatherIcon';
import { useTemperatureUnit } from '../hooks/useTemperatureUnit';

interface ForecastListProps {
  daily: DailyForecast[];
}

/** 多日預報橫向列表（見 DESIGN.md 3.2）。純呈現元件。 */
export function ForecastList({ daily }: ForecastListProps) {
  const unit = useTemperatureUnit((s) => s.unit);

  if (daily.length === 0) {
    return <p className="forecast-list__empty">目前沒有多日預報資料</p>;
  }

  return (
    <div className="forecast-list">
      {daily.map((day) => (
        <div key={day.date} className="forecast-list__item">
          <span className="forecast-list__day">{formatWeekday(day.date)}</span>
          <span className="forecast-list__date">{formatMonthDay(day.date)}</span>
          <WeatherIcon condition={day.condition} size={24} />
          <span className="forecast-list__temps">
            <strong>{formatTemperature(day.maxTemperatureC, unit)}</strong>
            {' / '}
            {formatTemperature(day.minTemperatureC, unit)}
          </span>
          {day.precipitationProbability !== undefined && (
            <span className="forecast-list__pop">💧 {day.precipitationProbability}%</span>
          )}
        </div>
      ))}
    </div>
  );
}
