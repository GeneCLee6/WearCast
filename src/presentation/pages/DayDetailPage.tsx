import { ArrowLeft } from 'lucide-react';
import type { City } from '../../domain/entities/City';
import type { WeatherForecast } from '../../domain/entities/WeatherForecast';
import { formatMonthDay, formatWeekday } from '../../shared/dateFormat';
import { formatTemperature } from '../../shared/temperature';
import { useTemperatureUnit } from '../hooks/useTemperatureUnit';
import { HourlyChart } from '../components/HourlyChart';
import { HourlyStrip } from '../components/HourlyStrip';
import { WeatherIcon } from '../components/WeatherIcon';
import { useLocale, useStrings } from '../hooks/useLocale';

interface DayDetailPageProps {
  city: City;
  forecast: WeatherForecast;
  /** ISO date, e.g. "2026-09-11" - already validated by the caller */
  date: string;
  onBack: () => void;
}

/**
 * DayDetailPage: the third level of the forecast drill-down (city list -> city -> one day).
 *
 * It draws only from the forecast already in the store. The Domain now carries every hourly entry
 * the provider returned, so opening a day is a filter over data the app has, not another API call -
 * which keeps the drill-down instant and costs no quota.
 *
 * How many hours a day actually has depends on the provider: Open-Meteo gives all 24, OpenWeatherMap
 * eight three-hourly slots, WeatherAPI.com nothing beyond three days out. The page renders whatever
 * exists rather than padding it, and the chart hides itself when there are too few points to draw a
 * meaningful curve.
 */
export function DayDetailPage({ city, forecast, date, onBack }: DayDetailPageProps) {
  const strings = useStrings();
  const locale = useLocale((s) => s.locale);
  const unit = useTemperatureUnit((s) => s.unit);

  const day = forecast.daily.find((entry) => entry.date === date);
  // Hourly entries are timestamps; the day they belong to is decided in the city's timezone, not the
  // viewer's, or a Taipei viewer would see Melbourne's evening hours filed under the wrong date.
  const offsetMs = (forecast.utcOffsetSeconds ?? 0) * 1000;
  const hoursForDay = forecast.hourly.filter(
    (entry) => new Date(entry.time + offsetMs).toISOString().slice(0, 10) === date,
  );

  return (
    <section className="day-detail">
      <button type="button" className="btn btn--ghost day-detail__back" onClick={onBack}>
        <ArrowLeft size={16} aria-hidden="true" />
        {strings.day.back(city.nameEn)}
      </button>

      <header className="day-detail__header">
        <div>
          <h2 className="day-detail__title">{formatWeekday(date, undefined, locale)}</h2>
          <p className="day-detail__date">{formatMonthDay(date, locale)}</p>
        </div>
        {day && (
          <div className="day-detail__summary">
            <WeatherIcon condition={day.condition} size={48} label={strings.translate.conditionText(day.conditionText, day.condition)} />
            <div className="day-detail__range">
              <span className="temp">{formatTemperature(day.maxTemperatureC, unit)}</span>
              <span className="day-detail__low temp">{formatTemperature(day.minTemperatureC, unit)}</span>
            </div>
          </div>
        )}
      </header>

      {day && <p className="day-detail__condition">{strings.translate.conditionText(day.conditionText, day.condition)}</p>}

      {hoursForDay.length >= 2 ? (
        <div className="card day-detail__chart">
          <div className="day-detail__chart-head">
            <h3 className="card__title">{strings.day.chartTitle}</h3>
            <p className="day-detail__legend">
              <span className="day-detail__legend-swatch" aria-hidden="true" />
              {strings.chart.precipitationAxis}
            </p>
          </div>
          <HourlyChart hourly={hoursForDay} utcOffsetSeconds={forecast.utcOffsetSeconds} now={forecast.fetchedAt} />
        </div>
      ) : (
        <p className="card__empty">{strings.day.noHourly}</p>
      )}

      {hoursForDay.length > 0 && (
        <div className="card day-detail__hours">
          <h3 className="card__title">{strings.day.hourByHour}</h3>
          <HourlyStrip
            hourly={hoursForDay}
            now={forecast.fetchedAt}
            utcOffsetSeconds={forecast.utcOffsetSeconds}
          />
        </div>
      )}
    </section>
  );
}
