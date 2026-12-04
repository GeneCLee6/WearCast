/**
 * Shared SVG path geometry for the hourly temperature curves (HourlyChart on the day view,
 * HourlyTimeline on the city view), so both draw the same, overshoot-free shape.
 */

/**
 * Build a smooth path through the points.
 *
 * Each segment is a cubic whose control points sit at the horizontal midpoint of the segment, at the
 * height of the respective endpoint. That keeps the curve from overshooting past a local minimum or
 * maximum - which matters here, because an overshoot would draw a temperature the forecast never
 * predicted.
 */
export function buildSmoothPath(points: ReadonlyArray<{ x: number; y: number }>): string {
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
