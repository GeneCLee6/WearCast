import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ForecastList } from '../../src/presentation/components/ForecastList';
import type { DailyForecast } from '../../src/domain/entities/WeatherForecast';
import { strings } from '../../src/presentation/strings';

const days: DailyForecast[] = [
  {
    date: '2026-09-08',
    maxTemperatureC: 31.4,
    minTemperatureC: 24.6,
    condition: 'clear-day',
    conditionText: 'Clear',
    precipitationProbability: 10,
  },
  {
    date: '2026-09-09',
    maxTemperatureC: 27.2,
    minTemperatureC: 22.1,
    condition: 'heavy-rain',
    conditionText: 'Heavy rain',
    // A provider without a precipitation probability yields undefined, which the UI must skip
    // gracefully rather than rendering "undefined%"
    precipitationProbability: undefined,
  },
];

describe('ForecastList', () => {
  it('shows the empty state when there is no forecast', () => {
    render(<ForecastList daily={[]} />);
    expect(screen.getByText(strings.forecast.empty)).toBeInTheDocument();
  });

  it('renders each day date with its high and low', () => {
    const { container } = render(<ForecastList daily={days} />);

    expect(screen.getByText('8 Sep')).toBeInTheDocument();
    expect(screen.getByText('9 Sep')).toBeInTheDocument();

    const mins = [...container.querySelectorAll('.forecast__temp--min')].map((el) => el.textContent);
    const maxes = [...container.querySelectorAll('.forecast__temp--max')].map((el) => el.textContent);
    expect(mins).toEqual(['25°C', '22°C']);
    expect(maxes).toEqual(['31°C', '27°C']);
  });

  it('gives every row a range bar scaled to the whole week, so rows are comparable', () => {
    const { container } = render(<ForecastList daily={days} />);

    const rows = container.querySelectorAll('.forecast__row');
    expect(rows).toHaveLength(2);

    const bars = container.querySelectorAll('.forecast__bar');
    expect(bars).toHaveLength(2);

    // The week runs 22.1 to 31.4. The second row's low is the week's low, so its bar starts at 0%
    expect((bars[1] as HTMLElement).style.marginInlineStart).toBe('0%');
    // The first row's low is higher, so its bar must be offset to the right
    expect(parseFloat((bars[0] as HTMLElement).style.marginInlineStart)).toBeGreaterThan(0);

    // The bar needs an accessible label, or a screen reader cannot read the range
    expect(screen.getByRole('img', { name: '25°C to 31°C' })).toBeInTheDocument();
  });

  it('shows the precipitation field only when there is a value (never "undefined%")', () => {
    render(<ForecastList daily={days} />);

    expect(screen.getByText('10%')).toBeInTheDocument();
    expect(screen.queryByText(/undefined/)).not.toBeInTheDocument();
  });
});
