import type { HourlyForecast } from '../../domain/entities/WeatherForecast';
import { formatHour } from '../../shared/dateFormat';
import { formatTemperature } from '../../shared/temperature';
import { useTemperatureUnit } from '../hooks/useTemperatureUnit';
import { strings } from '../strings';

interface HourlyChartProps {
  /** The hours to plot, already filtered to one day and sorted ascending */
  hourly: HourlyForecast[];
  /** The city's UTC offset, so the hour labels read in that city's local time */
  utcOffsetSeconds?: number;
  /** Reference instant for the "Now" label; passed in to keep rendering pure */
  now: number;
}

/**
 * The hourly temperature curve, drawn as inline SVG.
 *
 * Why hand-written SVG rather than a charting library: the data is one series plus a bar row, and
 * every colour has to come from the design tokens to work in both themes. Recharts or similar would
 * add roughly a hundred kilobytes to a PWA bundle and then need overriding to match the tokens
 * anyway. A path and some rects is less code than the configuration would be (KISS, RULES.md 3).
 *
 * The viewBox is fixed and the element scales with CSS, so the chart is responsive without any
 * measurement, resize listener or layout effect - and text scales uniformly because the aspect ratio
 * is preserved.
 */

/** Fixed drawing space. CSS scales the rendered size; these numbers never change. */
const VIEW_WIDTH = 720;
const VIEW_HEIGHT = 240;
const PADDING_X = 22;
/** The temperature curve lives between these two y values */
const CURVE_TOP = 34;
const CURVE_BOTTOM = 150;
/** Precipitation bars hang below the curve, growing upward from this baseline */
const BARS_BASELINE = 196;
const BARS_MAX_HEIGHT = 40;
const LABEL_Y = 222;
/** Label every Nth point, so 24 hours does not turn into 24 overlapping labels */
const LABEL_EVERY = 3;

interface Point {
  x: number;
  y: number;
  entry: HourlyForecast;
}

/**
 * Build a smooth path through the points.
 *
 * Each segment is a cubic whose control points sit at the horizontal midpoint of the segment, at the
 * height of the respective endpoint. That keeps the curve from overshooting past a local minimum or
 * maximum - which matters here, because an overshoot would draw a temperature the forecast never
 * predicted.
 */
function buildSmoothPath(points: Point[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  let path = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i += 1) {
    const previous = points[i - 1];
    const current = points[i];
    const midX = (previous.x + current.x) / 2;
    path += ` C ${midX} ${previous.y}, ${midX} ${current.y}, ${current.x} ${current.y}`;
  }
  return path;
}

export function HourlyChart({ hourly, utcOffsetSeconds, now }: HourlyChartProps) {
  const unit = useTemperatureUnit((s) => s.unit);

  if (hourly.length < 2) return null;

  const temperatures = hourly.map((entry) => entry.temperatureC);
  const minTemp = Math.min(...temperatures);
  const maxTemp = Math.max(...temperatures);
  // A flat day would divide by zero; one degree of span keeps the curve centred instead
  const span = Math.max(maxTemp - minTemp, 1);

  const usableWidth = VIEW_WIDTH - PADDING_X * 2;
  const step = hourly.length > 1 ? usableWidth / (hourly.length - 1) : 0;

  const points: Point[] = hourly.map((entry, index) => ({
    x: PADDING_X + index * step,
    y: CURVE_BOTTOM - ((entry.temperatureC - minTemp) / span) * (CURVE_BOTTOM - CURVE_TOP),
    entry,
  }));

  const linePath = buildSmoothPath(points);
  // Close the path down to the baseline so the area under the curve can be filled
  const areaPath = `${linePath} L ${points[points.length - 1].x} ${CURVE_BOTTOM} L ${points[0].x} ${CURVE_BOTTOM} Z`;

  return (
    <svg
      className="chart"
      viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
      role="img"
      aria-label={strings.chart.label(
        formatTemperature(minTemp, unit),
        formatTemperature(maxTemp, unit),
        hourly.length,
      )}
    >
      <defs>
        {/* Fades the filled area out towards the baseline so it reads as depth, not a solid block */}
        <linearGradient id="chart-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.28" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
        </linearGradient>
      </defs>

      <path className="chart__area" d={areaPath} fill="url(#chart-area)" />
      <path className="chart__line" d={linePath} fill="none" />

      {points.map((point, index) => {
        const showLabel = index % LABEL_EVERY === 0;
        const probability = point.entry.precipitationProbability;
        const barHeight =
          probability === undefined ? 0 : Math.max((probability / 100) * BARS_MAX_HEIGHT, probability > 0 ? 2 : 0);

        return (
          <g key={point.entry.time}>
            {showLabel && (
              <>
                <circle className="chart__dot" cx={point.x} cy={point.y} r="3" />
                <text className="chart__temp" x={point.x} y={point.y - 12} textAnchor="middle">
                  {formatTemperature(point.entry.temperatureC, unit)}
                </text>
                <text className="chart__time" x={point.x} y={LABEL_Y} textAnchor="middle">
                  {formatHour(point.entry.time, now, utcOffsetSeconds)}
                </text>
              </>
            )}
            {barHeight > 0 && (
              <rect
                className="chart__bar"
                x={point.x - Math.min(step * 0.3, 8)}
                y={BARS_BASELINE - barHeight}
                width={Math.min(step * 0.6, 16)}
                height={barHeight}
                rx="2"
              />
            )}
          </g>
        );
      })}

    </svg>
  );
}
