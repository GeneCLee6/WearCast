import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from '@testing-library/react';
import { render, screen } from '@testing-library/react';
import { useTemperatureUnit } from '../../src/presentation/hooks/useTemperatureUnit';
import { CityCard } from '../../src/presentation/components/CityCard';
import { ForecastList } from '../../src/presentation/components/ForecastList';
import { STORAGE_KEYS } from '../../src/shared/constants';
import { DEFAULT_FAVORITE_CITIES } from '../../src/shared/constants';
import type { WeatherEntry } from '../../src/application/stores/useWeatherStore';

/**
 * The Celsius/Fahrenheit toggle (PRD.md 3.5 and v1.2 in section 7).
 * The point: the Domain stores Celsius throughout, conversion happens only at render time, and the
 * preference persists the same way the theme does.
 */

const city = DEFAULT_FAVORITE_CITIES[0];

const entry: WeatherEntry = {
  status: 'success',
  forecast: {
    cityId: city.id,
    current: { observedAt: 0, temperatureC: 20, condition: 'clear-day', conditionText: 'Clear', isDaytime: true },
    daily: [],
    fetchedAt: 0,
    isStale: false,
  },
  outfitSuggestion: null,
  error: null,
};

describe('temperature unit toggle', () => {
  beforeEach(() => {
    window.localStorage.clear();
    act(() => useTemperatureUnit.getState().setUnit('C'));
  });

  it('defaults to Celsius', () => {
    render(
      <CityCard city={city} entry={entry} effectiveTheme="light" onSelect={vi.fn()} onRemove={vi.fn()} canRemove />,
    );
    expect(screen.getByText('20°C')).toBeInTheDocument();
  });

  it('city cards show the converted temperature after switching to Fahrenheit', () => {
    render(
      <CityCard city={city} entry={entry} effectiveTheme="light" onSelect={vi.fn()} onRemove={vi.fn()} canRemove />,
    );

    act(() => useTemperatureUnit.getState().toggleUnit());

    expect(screen.getByText('68°F')).toBeInTheDocument(); // 20°C = 68°F
  });

  it('the multi-day forecast switches units too', () => {
    act(() => useTemperatureUnit.getState().setUnit('F'));

    const { container } = render(
      <ForecastList
        daily={[
          {
            date: '2026-09-08',
            maxTemperatureC: 30,
            minTemperatureC: 10,
            condition: 'clear-day',
            conditionText: 'Clear',
          },
        ]}
      />,
    );

    // Since the redesign each day is a low / range bar / high row rather than one combined node
    expect(container.querySelector('.forecast__temp--min')?.textContent).toBe('50°F'); // 10°C
    expect(container.querySelector('.forecast__temp--max')?.textContent).toBe('86°F'); // 30°C
  });

  it('persists the preference to localStorage, the same way the theme does', () => {
    act(() => useTemperatureUnit.getState().setUnit('F'));
    expect(window.localStorage.getItem(STORAGE_KEYS.temperatureUnit)).toBe('F');

    act(() => useTemperatureUnit.getState().toggleUnit());
    expect(window.localStorage.getItem(STORAGE_KEYS.temperatureUnit)).toBe('C');
  });
});
