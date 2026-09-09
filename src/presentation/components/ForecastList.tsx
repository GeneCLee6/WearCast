import { Droplets } from 'lucide-react';
import type { DailyForecast } from '../../domain/entities/WeatherForecast';
import { formatMonthDay, formatWeekday } from '../../shared/dateFormat';
import { formatTemperature } from '../../shared/temperature';
import { WeatherIcon } from './WeatherIcon';
import { useTemperatureUnit } from '../hooks/useTemperatureUnit';
import { strings } from '../strings';
import { temperatureScaleVar } from '../weatherVisuals';

interface ForecastListProps {
  daily: DailyForecast[];
}

/**
 * 多日預報（見 DESIGN.md 3.2）。純呈現元件。
 *
 * 版面採「每天一列」而非橫向的小方塊：每列都有溫度範圍條，
 * 讓使用者一眼就能比較「哪幾天比較冷、哪幾天溫差大」——這是單看
 * 「31° / 25°」這種裸數字讀不出來的資訊，也是 Apple Weather 採用同樣做法的原因。
 *
 * 溫度條的位置是相對於「整週的最低到最高溫」計算的，因此各列彼此可比較。
 */
export function ForecastList({ daily }: ForecastListProps) {
  const unit = useTemperatureUnit((s) => s.unit);

  if (daily.length === 0) {
    return <p className="forecast__empty">{strings.forecast.empty}</p>;
  }

  // 整週的溫度範圍：所有溫度條共用同一個刻度，列與列之間才有可比性
  const weekMin = Math.min(...daily.map((day) => day.minTemperatureC));
  const weekMax = Math.max(...daily.map((day) => day.maxTemperatureC));
  const weekSpan = Math.max(weekMax - weekMin, 1); // 避免整週同溫時除以 0

  return (
    <ol className="forecast">
      {daily.map((day) => {
        const offsetPercent = ((day.minTemperatureC - weekMin) / weekSpan) * 100;
        const widthPercent = Math.max(((day.maxTemperatureC - day.minTemperatureC) / weekSpan) * 100, 6);

        return (
          <li key={day.date} className="forecast__row">
            <div className="forecast__day">
              <span className="forecast__weekday">{formatWeekday(day.date)}</span>
              <span className="forecast__date" data-numeric>
                {formatMonthDay(day.date)}
              </span>
            </div>

            <WeatherIcon condition={day.condition} size={34} label={day.conditionText} />

            <div className="forecast__pop" data-numeric>
              {day.precipitationProbability !== undefined && day.precipitationProbability > 0 ? (
                <>
                  <Droplets size={14} aria-hidden="true" />
                  <span>{day.precipitationProbability}%</span>
                </>
              ) : null}
            </div>

            <span className="forecast__temp forecast__temp--min temp">
              {formatTemperature(day.minTemperatureC, unit)}
            </span>

            {/* 溫度範圍條：位置與寬度都相對於整週的最低/最高溫 */}
            <div
              className="forecast__track"
              role="img"
              aria-label={`${formatTemperature(day.minTemperatureC, unit)} to ${formatTemperature(day.maxTemperatureC, unit)}`}
            >
              <div
                className="forecast__bar"
                style={{
                  marginInlineStart: `${offsetPercent}%`,
                  width: `${widthPercent}%`,
                  background: `linear-gradient(90deg, ${temperatureScaleVar(day.minTemperatureC)}, ${temperatureScaleVar(day.maxTemperatureC)})`,
                }}
              />
            </div>

            <span className="forecast__temp forecast__temp--max temp">
              {formatTemperature(day.maxTemperatureC, unit)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
