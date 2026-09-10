import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CityCard } from '../../src/presentation/components/CityCard';
import type { WeatherEntry } from '../../src/application/stores/useWeatherStore';
import type { WeatherForecast } from '../../src/domain/entities/WeatherForecast';
import { DEFAULT_FAVORITE_CITIES } from '../../src/shared/constants';
import { strings } from '../../src/presentation/strings';

const city = DEFAULT_FAVORITE_CITIES[0];

function makeForecast(overrides: Partial<WeatherForecast['current']> = {}): WeatherForecast {
  return {
    cityId: city.id,
    current: {
      observedAt: 0,
      temperatureC: 18.4,
      condition: 'clear-day',
      conditionText: 'Clear',
      isDaytime: true,
      ...overrides,
    },
    daily: [],
    fetchedAt: 0,
    isStale: false,
  };
}

function makeEntry(overrides: Partial<WeatherEntry> = {}): WeatherEntry {
  return { status: 'success', forecast: makeForecast(), outfitSuggestion: null, error: null, ...overrides };
}

describe('CityCard', () => {
  it('shows the city name, country and rounded temperature', () => {
    render(
      <CityCard city={city} entry={makeEntry()} effectiveTheme="light" onSelect={vi.fn()} onRemove={vi.fn()} canRemove />,
    );

    expect(screen.getByText('Hsinchu')).toBeInTheDocument();
    expect(screen.getByText('Taiwan')).toBeInTheDocument();
    expect(screen.getByText('18°C')).toBeInTheDocument();
    // The card renders the English name only; the Chinese name fields were removed from City
    expect(screen.queryByText('Hsinchu, Taiwan')).not.toBeInTheDocument();
  });

  it('loading, error and stale states each show their own message, never a blank card', () => {
    const { container, rerender } = render(
      <CityCard
        city={city}
        entry={makeEntry({ status: 'loading', forecast: null })}
        effectiveTheme="light"
        onSelect={vi.fn()}
        onRemove={vi.fn()}
        canRemove
      />,
    );
    // Loading uses skeletons rather than a "loading" label, so the layout does not jump when data lands
    expect(container.querySelectorAll('.skeleton').length).toBeGreaterThan(0);

    rerender(
      <CityCard
        city={city}
        entry={makeEntry({ status: 'error', forecast: null, error: 'API down' })}
        effectiveTheme="light"
        onSelect={vi.fn()}
        onRemove={vi.fn()}
        canRemove
      />,
    );
    expect(screen.getByText(strings.detail.error)).toBeInTheDocument();

    rerender(
      <CityCard
        city={city}
        entry={makeEntry({ status: 'stale' })}
        effectiveTheme="light"
        onSelect={vi.fn()}
        onRemove={vi.fn()}
        canRemove
      />,
    );
    expect(screen.getByText(strings.detail.stale)).toBeInTheDocument();
  });

  it('dark mode always uses the night gradient rather than mixing in condition gradients (DESIGN.md 5)', () => {
    const { container } = render(
      <CityCard city={city} entry={makeEntry()} effectiveTheme="dark" onSelect={vi.fn()} onRemove={vi.fn()} canRemove />,
    );
    expect(container.querySelector('.city-card')).toHaveClass('gradient-night');
  });

  it('light mode applies the gradient for the current condition', () => {
    const entry = makeEntry({ forecast: makeForecast({ condition: 'heavy-rain' }) });
    const { container } = render(
      <CityCard city={city} entry={entry} effectiveTheme="light" onSelect={vi.fn()} onRemove={vi.fn()} canRemove />,
    );
    expect(container.querySelector('.city-card')).toHaveClass('gradient-rain');
  });

  it('tapping the card body reports the city id, and the remove button calls onRemove', async () => {
    const onSelect = vi.fn();
    const onRemove = vi.fn();
    render(
      <CityCard city={city} entry={makeEntry()} effectiveTheme="light" onSelect={onSelect} onRemove={onRemove} canRemove />,
    );

    await userEvent.click(screen.getByRole('button', { name: strings.cityList.viewCityLabel(city.nameEn) }));
    expect(onSelect).toHaveBeenCalledWith(city.id);

    await userEvent.click(screen.getByRole('button', { name: strings.cityList.removeCityLabel(city.nameEn) }));
    expect(onRemove).toHaveBeenCalledWith(city.id);
  });

  it('hides the remove button when canRemove is false (the list keeps at least one city)', () => {
    render(
      <CityCard
        city={city}
        entry={makeEntry()}
        effectiveTheme="light"
        onSelect={vi.fn()}
        onRemove={vi.fn()}
        canRemove={false}
      />,
    );
    expect(
      screen.queryByRole('button', { name: strings.cityList.removeCityLabel(city.nameEn) }),
    ).not.toBeInTheDocument();
  });
});
