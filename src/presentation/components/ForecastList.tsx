import { Droplets } from 'lucide-react';
import type { DailyForecast } from '../../domain/entities/WeatherForecast';
import { formatMonthDay, formatWeekday } from '../../shared/dateFormat';
import { formatTemperature } from '../../shared/temperature';
import { WeatherIcon } from './WeatherIcon';
import { useTemperatureUnit } from '../hooks/useTemperatureUnit';
import { useLocale, useStrings } from '../hooks/useLocale';
import { temperatureScaleVar } from '../weatherVisuals';

interface ForecastListProps {
  daily: DailyForecast[];
  /**
   * Opens the day drill-down. Optional: when absent the rows render as plain list items, which keeps
   * the component usable anywhere a day is not clickable.
   */
  onSelectDay?: (date: string) => void;
}

/**
 * The multi-day forecast (DESIGN.md 3.2). A pure presentation component.
 *
 * One row per day rather than a strip of small boxes, because each row carries a temperature range
 * bar. That makes "which days are colder" and "which days swing the most" readable at a glance -
 * information bare numbers like "31 / 25" simply do not convey, which is why Apple Weather uses the
 * same treatment.
 *
 * Bar positions are computed against the whole week's minimum and maximum, so rows are directly
 * comparable with each other.
 */
export function ForecastList({ daily, onSelectDay }: ForecastListProps) {
  const strings = useStrings();
  const locale = useLocale((s) => s.locale);
  const unit = useTemperatureUnit((s) => s.unit);

  if (daily.length === 0) {
    return <p className="forecast__empty">{strings.forecast.empty}</p>;
  }

  // The week's range. Every bar shares this scale, which is what makes rows comparable.
  const weekMin = Math.min(...daily.map((day) => day.minTemperatureC));
  const weekMax = Math.max(...daily.map((day) => day.maxTemperatureC));
  const weekSpan = Math.max(weekMax - weekMin, 1); // Guard against dividing by zero on a flat week

  return (
    <ol className="forecast">
      {daily.map((day) => {
        const offsetPercent = ((day.minTemperatureC - weekMin) / weekSpan) * 100;
        const widthPercent = Math.max(((day.maxTemperatureC - day.minTemperatureC) / weekSpan) * 100, 6);

        return (
          <li key={day.date} className="forecast__row">
            {/*
              The whole row is the target rather than a small chevron: it is a large, obvious hit
              area on touch, and it keeps the row readable as one thing rather than content plus a
              control. When no handler is supplied the button simply is not rendered.
            */}
            {onSelectDay && (
              <button
                type="button"
                className="forecast__open"
                onClick={() => onSelectDay(day.date)}
                aria-label={strings.day.openLabel(`${formatWeekday(day.date, undefined, locale)} ${formatMonthDay(day.date, locale)}`)}
              />
            )}
            <div className="forecast__day">
              <span className="forecast__weekday">{formatWeekday(day.date, undefined, locale)}</span>
              <span className="forecast__date" data-numeric>
                {formatMonthDay(day.date, locale)}
              </span>
            </div>

            <WeatherIcon condition={day.condition} size={34} label={strings.translate.conditionText(day.conditionText, day.condition)} />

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

            {/* Range bar: both offset and width are relative to the week's min and max */}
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
