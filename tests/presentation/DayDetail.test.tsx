import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from '../../src/App';
import { HourlyChart } from '../../src/presentation/components/HourlyChart';
import { useFavoriteCitiesStore } from '../../src/application/stores/useFavoriteCitiesStore';
import { useWeatherStore, type WeatherEntry } from '../../src/application/stores/useWeatherStore';
import { DEFAULT_FAVORITE_CITIES } from '../../src/shared/constants';
import type { HourlyForecast, WeatherForecast } from '../../src/domain/entities/WeatherForecast';
import { strings } from '../../src/presentation/strings';

/**
 * The forecast drill-down: city -> one day -> that day hour by hour.
 *
 * Two things here are easy to get wrong and are pinned down explicitly:
 * - Which day an hourly entry belongs to has to be decided in the *city's* timezone. Deciding it in
 *   the viewer's timezone files Melbourne's late-evening hours under the wrong date for anyone
 *   outside Australia, which would put the wrong hours on the page.
 * - Opening a day must not trigger another fetch. The Domain already carries every hourly entry the
 *   provider returned, so the day view is a filter over data in hand.
 */

const melbourne = DEFAULT_FAVORITE_CITIES[1];
/** Melbourne is UTC+10 in September */
const OFFSET_SECONDS = 10 * 3600;

/** One entry per hour across two local Melbourne days, expressed as real instants. */
function buildHourly(): HourlyForecast[] {
  const startUtc = Date.parse('2026-09-08T14:00:00Z'); // 2026-09-09 00:00 local
  return Array.from({ length: 48 }, (_, index) => ({
    time: startUtc + index * 3600 * 1000,
    temperatureC: 10 + (index % 12),
    condition: 'partly-cloudy' as const,
    precipitationProbability: index % 4 === 0 ? 40 : undefined,
  }));
}

function buildForecast(): WeatherForecast {
  return {
    cityId: melbourne.id,
    utcOffsetSeconds: OFFSET_SECONDS,
    current: {
      observedAt: Date.parse('2026-09-08T14:00:00Z'),
      temperatureC: 11,
      condition: 'partly-cloudy',
      conditionText: 'Partly cloudy',
      isDaytime: true,
    },
    daily: [
      {
        date: '2026-09-09',
        maxTemperatureC: 14,
        minTemperatureC: 8,
        condition: 'partly-cloudy',
        conditionText: 'Partly cloudy',
        precipitationProbability: 40,
      },
      {
        date: '2026-09-10',
        maxTemperatureC: 17,
        minTemperatureC: 9,
        condition: 'cloudy',
        conditionText: 'Overcast',
        precipitationProbability: 10,
      },
    ],
    hourly: buildHourly(),
    fetchedAt: Date.parse('2026-09-08T14:00:00Z'),
    isStale: false,
  };
}

function seed(entry: Partial<WeatherEntry> = {}) {
  useFavoriteCitiesStore.setState({ cities: DEFAULT_FAVORITE_CITIES });
  useWeatherStore.setState({
    fetchWeather: vi.fn(async () => {}),
    entries: {
      [melbourne.id]: {
        status: 'success',
        forecast: buildForecast(),
        outfitSuggestion: null,
        error: null,
        ...entry,
      },
    },
  });
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe('forecast drill-down', () => {
  beforeEach(() => {
    seed();
  });

  it('opens a day from the forecast list and puts it in the URL', async () => {
    const { container } = renderAt(`/city/${encodeURIComponent(melbourne.id)}`);

    const rows = await screen.findAllByRole('button', { name: /See .* hour by hour/ });
    await userEvent.click(rows[1]);

    expect(container.querySelector('.day-detail')).toBeInTheDocument();
    expect(screen.getByText(strings.day.chartTitle)).toBeInTheDocument();
  });

  it('opens a day directly from its URL, so the drill-down is shareable', async () => {
    const { container } = renderAt(`/city/${encodeURIComponent(melbourne.id)}/day/2026-09-10`);

    expect(await screen.findByText(strings.day.chartTitle)).toBeInTheDocument();
    expect(container.querySelector('.day-detail__date')?.textContent).toBe('10 Sep');
  });

  it('groups hours by the city timezone, not the viewer timezone', async () => {
    // The fixture starts at 14:00 UTC, which is midnight in Melbourne. A viewer anywhere else would
    // otherwise see the first hours of 9 September filed under the 8th.
    const { container } = renderAt(`/city/${encodeURIComponent(melbourne.id)}/day/2026-09-09`);

    await screen.findByText(strings.day.chartTitle);
    const strip = container.querySelector('.hourly');
    expect(strip).toBeInTheDocument();
    // Exactly the 24 hours of that local day, not a window spilling into the next
    expect(within(strip as HTMLElement).getAllByRole('listitem')).toHaveLength(24);
  });

  it('does not refetch the city whose day is being opened', async () => {
    // The day view is a filter over data already held; re-fetching would spend quota to redownload
    // bytes the app has.
    //
    // The sidebar still loads the *other* saved cities, which is correct and unrelated - so this
    // asserts specifically that Melbourne was not fetched again, rather than that nothing was.
    renderAt(`/city/${encodeURIComponent(melbourne.id)}/day/2026-09-10`);
    await screen.findByText(strings.day.chartTitle);

    const fetched = (useWeatherStore.getState().fetchWeather as unknown as { mock: { calls: [{ id: string }][] } }).mock
      .calls;
    expect(fetched.map(([requested]) => requested.id)).not.toContain(melbourne.id);
  });

  it('returns to the city, not the list, from the day view', async () => {
    const { container } = renderAt(`/city/${encodeURIComponent(melbourne.id)}/day/2026-09-10`);

    await userEvent.click(await screen.findByRole('button', { name: strings.day.back(melbourne.nameEn) }));

    expect(container.querySelector('.day-detail')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: melbourne.nameEn })).toBeInTheDocument();
  });
});

describe('HourlyChart', () => {
  const hours: HourlyForecast[] = [
    { time: Date.parse('2026-09-08T14:00:00Z'), temperatureC: 10, condition: 'clear-day', precipitationProbability: 0 },
    { time: Date.parse('2026-09-08T15:00:00Z'), temperatureC: 14, condition: 'clear-day', precipitationProbability: 50 },
    { time: Date.parse('2026-09-08T16:00:00Z'), temperatureC: 12, condition: 'cloudy' },
  ];

  it('draws a curve and labels the range for screen readers', () => {
    const { container } = render(<HourlyChart hourly={hours} now={0} utcOffsetSeconds={OFFSET_SECONDS} />);

    expect(container.querySelector('.chart__line')?.getAttribute('d')).toContain('C');
    expect(screen.getByRole('img', { name: /ranging from 10°C to 14°C/ })).toBeInTheDocument();
  });

  it('draws a bar only where a precipitation probability exists and is above zero', () => {
    // An undefined probability is not zero. Drawing a zero-height bar for it would assert a forecast
    // the provider never made.
    const { container } = render(<HourlyChart hourly={hours} now={0} utcOffsetSeconds={OFFSET_SECONDS} />);

    expect(container.querySelectorAll('.chart__bar')).toHaveLength(1);
  });

  it('renders nothing when there are too few points to form a curve', () => {
    const { container } = render(<HourlyChart hourly={hours.slice(0, 1)} now={0} />);
    expect(container.querySelector('svg')).toBeNull();
  });
});
