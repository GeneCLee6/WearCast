import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { HourlyTimeline } from '../../src/presentation/components/HourlyTimeline';
import type { HourlyForecast } from '../../src/domain/entities/WeatherForecast';
import { strings } from '../../src/presentation/strings';

/**
 * The wide-screen 24-hour curve (DESIGN.md 3.2): marks every three hours visually, and every hour
 * as a table for screen readers.
 */
const HOUR = 60 * 60 * 1000;
const start = Date.UTC(2026, 11, 4, 0, 0);
const hourly: HourlyForecast[] = Array.from({ length: 30 }, (_, i) => ({
  time: start + i * HOUR,
  temperatureC: 15 + Math.round(5 * Math.sin(i / 4)),
  condition: 'clear',
  precipitationProbability: i % 5 === 0 ? 40 : 0,
}));

describe('HourlyTimeline', () => {
  it('exposes all 24 hours to screen readers as a table, and hides the drawing', () => {
    const { container } = render(<HourlyTimeline hourly={hourly} now={start} utcOffsetSeconds={0} />);

    const table = screen.getByRole('table', { name: strings.timeline.tableCaption });
    // One header row plus 24 hours, never more than the next day
    expect(within(table).getAllByRole('row')).toHaveLength(25);
    expect(within(table).getByRole('rowheader', { name: 'Now' })).toBeInTheDocument();
    expect(container.querySelector('.timeline__visual')).toHaveAttribute('aria-hidden', 'true');
  });

  it('labels every third hour, alternating marks being droppable on narrow cards', () => {
    const { container } = render(<HourlyTimeline hourly={hourly} now={start} utcOffsetSeconds={0} />);
    const marks = container.querySelectorAll('.timeline__mark');
    expect(marks).toHaveLength(8);
    expect(container.querySelectorAll('.timeline__mark.timeline__minor')).toHaveLength(4);
    expect(marks[0]).toHaveClass('timeline__mark--now');
  });

  it('renders nothing with fewer than two hours to draw', () => {
    const { container } = render(<HourlyTimeline hourly={hourly.slice(0, 1)} now={start} />);
    expect(container).toBeEmptyDOMElement();
  });
});
