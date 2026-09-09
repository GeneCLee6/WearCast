import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CityListPage } from '../../src/presentation/pages/CityListPage';
import { useFavoriteCitiesStore } from '../../src/application/stores/useFavoriteCitiesStore';
import { useWeatherStore, type WeatherEntry } from '../../src/application/stores/useWeatherStore';
import { createMockWeatherApiClient } from '../../src/data/adapters/MockWeatherApiClient';
import { generateOutfitSuggestion } from '../../src/domain/usecases/GenerateOutfitSuggestion';
import { DEFAULT_FAVORITE_CITIES } from '../../src/shared/constants';
import { strings } from '../../src/presentation/strings';

/**
 * Component tests for CityListPage: that Presentation reads only from Application-layer stores, and
 * that the default cities Hsinchu and Melbourne actually reach the screen (a core rule in CLAUDE.md).
 */
async function seedSuccessEntries(): Promise<Record<string, WeatherEntry>> {
  const client = createMockWeatherApiClient(() => 0);
  const entries: Record<string, WeatherEntry> = {};
  for (const city of DEFAULT_FAVORITE_CITIES) {
    const forecast = await client.getCurrentAndForecast(city, 5);
    entries[city.id] = {
      status: 'success',
      forecast,
      outfitSuggestion: generateOutfitSuggestion(forecast),
      error: null,
    };
  }
  return entries;
}

// The store is a module singleton and these tests replace fetchWeather, so the original is kept
// here and restored for each case
const realFetchWeather = useWeatherStore.getState().fetchWeather;

describe('CityListPage', () => {
  beforeEach(() => {
    useFavoriteCitiesStore.setState({ cities: DEFAULT_FAVORITE_CITIES });
    useWeatherStore.setState({ entries: {}, fetchWeather: realFetchWeather });
  });

  it('renders the default cities (Hsinchu, Melbourne) in the store order', async () => {
    useWeatherStore.setState({ entries: await seedSuccessEntries() });

    render(<CityListPage effectiveTheme="light" onSelectCity={() => {}} />);

    const cardNames = screen.getAllByText(/^(Hsinchu|Melbourne)$/).map((el) => el.textContent);
    expect(cardNames).toEqual(['Hsinchu', 'Melbourne']);
  });

  it('passes the city id to onSelectCity when a card is tapped', async () => {
    useWeatherStore.setState({ entries: await seedSuccessEntries() });
    const selected: string[] = [];

    render(<CityListPage effectiveTheme="light" onSelectCity={(id) => selected.push(id)} />);
    await userEvent.click(
      screen.getByRole('button', { name: strings.cityList.viewCityLabel(DEFAULT_FAVORITE_CITIES[1].nameEn) }),
    );

    expect(selected).toEqual([DEFAULT_FAVORITE_CITIES[1].id]);
  });

  it('triggers exactly one fetch per city that is still idle', async () => {
    const fetchWeather = vi.fn(async () => {});
    useWeatherStore.setState({ fetchWeather });

    render(<CityListPage effectiveTheme="light" onSelectCity={() => {}} />);

    await waitFor(() => {
      expect(fetchWeather).toHaveBeenCalledTimes(DEFAULT_FAVORITE_CITIES.length);
    });
    expect(fetchWeather.mock.calls.map(([city]) => (city as { id: string }).id)).toEqual(
      DEFAULT_FAVORITE_CITIES.map((c) => c.id),
    );
  });

  it('shows an explicit error on every card when loading fails, never a blank one', async () => {
    useWeatherStore.setState({
      fetchWeather: async () => {},
      entries: Object.fromEntries(
        DEFAULT_FAVORITE_CITIES.map((city) => [
          city.id,
          { status: 'error' as const, forecast: null, outfitSuggestion: null, error: 'No weather API key configured' },
        ]),
      ),
    });

    render(<CityListPage effectiveTheme="light" onSelectCity={() => {}} />);

    expect(screen.getAllByText(strings.detail.error)).toHaveLength(DEFAULT_FAVORITE_CITIES.length);
  });
});
