import type { HourlyForecast } from '../../domain/entities/WeatherForecast';
import { formatHour } from '../../shared/dateFormat';
import { formatTemperature } from '../../shared/temperature';
import { useTemperatureUnit } from '../hooks/useTemperatureUnit';
import { buildSmoothPath } from '../chartPath';
import { WeatherIcon } from './WeatherIcon';
import { useLocale, useStrings } from '../hooks/useLocale';

interface HourlyTimelineProps {
  hourly: HourlyForecast[];
  /** The instant the forecast was fetched, which decides the "Now" label (kept out of render) */
  now: number;
  /** The city's UTC offset, so labels read in the city's local time */
  utcOffsetSeconds?: number;
}

/** The strip covers the next day, whatever the provider's granularity */
const TIMELINE_ENTRIES = 24;
/** The curve stays inside this vertical band of the plot (percent), so the stroke is never clipped */
const CURVE_TOP = 10;
const CURVE_BOTTOM = 88;
/** Rain bars rise from the bottom of the plot, at most this tall (percent) */
const RAIN_MAX = 34;

/**
 * HourlyTimeline: the next 24 hours as one temperature curve spanning the card (DESIGN.md 3.2).
 *
 * This replaces the horizontally scrolling row of tiles on wide screens. A curve shows the shape of
 * the day - when it warms up, when it cools off - at a glance, and it always fits the card's width,
 * so nothing scrolls.
 *
 * - Marks every three hours carry the time, the weather icon, the temperature and the chance of
 *   rain. On a narrow card every other mark is dropped by a container query, so labels never collide.
 * - The curve is an SVG stretched to the plot with preserveAspectRatio="none" (non-scaling stroke),
 *   while every label is HTML positioned in percent. Text therefore never distorts, at any width.
 * - The visual is aria-hidden; screen readers get the same hours as a real table.
 */
export function HourlyTimeline({ hourly, now, utcOffsetSeconds }: HourlyTimelineProps) {
  const strings = useStrings();
  const locale = useLocale((s) => s.locale);
  const unit = useTemperatureUnit((s) => s.unit);
  const visible = hourly.slice(0, TIMELINE_ENTRIES);
  if (visible.length < 2) return null;

  const temperatures = visible.map((entry) => entry.temperatureC);
  const min = Math.min(...temperatures);
  const max = Math.max(...temperatures);
  const span = Math.max(max - min, 1);
  const last = visible.length - 1;

  const points = visible.map((entry, index) => ({
    x: (index / last) * 100,
    y: CURVE_BOTTOM - ((entry.temperatureC - min) / span) * (CURVE_BOTTOM - CURVE_TOP),
    entry,
  }));
  const linePath = buildSmoothPath(points);
  const areaPath = `${linePath} L 100 100 L 0 100 Z`;

  // Hourly data gets a mark every 3 hours; three-hourly data (OpenWeatherMap) marks every entry
  const markEvery = visible.length > 12 ? 3 : 1;
  const marks = points.filter((_, index) => index % markEvery === 0);
  const barWidth = Math.min(60 / visible.length, 2.4);

  return (
    <div className="timeline">
      <div className="timeline__visual" aria-hidden="true">
        <div className="timeline__plot">
          <svg className="timeline__svg" viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">
            {points.map(({ x, entry }) =>
              entry.precipitationProbability ? (
                <rect
                  key={`rain-${entry.time}`}
                  className="timeline__rain"
                  x={x - barWidth / 2}
                  y={100 - (entry.precipitationProbability / 100) * RAIN_MAX}
                  width={barWidth}
                  height={(entry.precipitationProbability / 100) * RAIN_MAX}
                />
              ) : null,
            )}
            <path className="timeline__area" d={areaPath} />
            <path className="timeline__line" d={linePath} vectorEffect="non-scaling-stroke" />
          </svg>

          {marks.map((point, markIndex) => (
            <span
              key={`dot-${point.entry.time}`}
              className={`timeline__point${markIndex === 0 ? ' timeline__point--now' : ''}${markIndex % 2 === 1 ? ' timeline__minor' : ''}`}
              style={{ left: `${point.x}%`, top: `${point.y}%` }}
            >
              <span className="timeline__temp temp">{formatTemperature(point.entry.temperatureC, unit)}</span>
            </span>
          ))}
        </div>

        <ol className="timeline__marks">
          {marks.map((point, markIndex) => (
            <li
              key={point.entry.time}
              className={`timeline__mark${markIndex === 0 ? ' timeline__mark--now' : ''}${markIndex % 2 === 1 ? ' timeline__minor' : ''}`}
              style={{ left: `${point.x}%` }}
            >
              <span className="timeline__time" data-numeric>
                {formatHour(point.entry.time, now, utcOffsetSeconds, locale)}
              </span>
              <WeatherIcon condition={point.entry.condition} size={26} decorative />
              <span className="timeline__pop" data-numeric>
                {point.entry.precipitationProbability ? `${point.entry.precipitationProbability}%` : ''}
              </span>
            </li>
          ))}
        </ol>
      </div>

      {/* A table ignores height: 1px, so the wrapper (not the table) is the visually hidden box. */}
      <div className="visually-hidden">
      <table>
        <caption>{strings.timeline.tableCaption}</caption>
        <thead>
          <tr>
            <th scope="col">{strings.timeline.time}</th>
            <th scope="col">{strings.timeline.condition}</th>
            <th scope="col">{strings.timeline.temperature}</th>
            <th scope="col">{strings.timeline.rain}</th>
          </tr>
        </thead>
        <tbody>
          {visible.map((entry) => (
            <tr key={entry.time}>
              <th scope="row">{formatHour(entry.time, now, utcOffsetSeconds, locale)}</th>
              <td>{strings.translate.conditionLabel[entry.condition]}</td>
              <td>{formatTemperature(entry.temperatureC, unit)}</td>
              <td>
                {entry.precipitationProbability !== undefined
                  ? `${entry.precipitationProbability}%`
                  : strings.today.unavailable}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}
