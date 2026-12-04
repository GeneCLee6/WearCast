import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CityListPage } from '../../src/presentation/pages/CityListPage';
import { useFavoriteCitiesStore } from '../../src/application/stores/useFavoriteCitiesStore';
import { useWeatherStore } from '../../src/application/stores/useWeatherStore';
import { createCity, type City } from '../../src/domain/entities/City';
import { DEFAULT_FAVORITE_CITIES, MAX_SAVED_CITIES } from '../../src/shared/constants';
import { strings } from '../../src/presentation/strings';

/**
 * The saved-city cap in the UI (DESIGN.md 3.1). The rule itself is covered in
 * tests/domain/ManageFavoriteCities.test.ts; these check the list explains it and blocks adding.
 */
function citiesOf(count: number): City[] {
  const extra = Array.from({ length: Math.max(count - DEFAULT_FAVORITE_CITIES.length, 0) }, (_, i) =>
    createCity({ nameEn: `City ${i + 1}`, countryEn: 'Testland', latitude: i + 1, longitude: i + 1, sortOrder: i + 2 }),
  );
  return [...DEFAULT_FAVORITE_CITIES, ...extra].slice(0, count);
}

function renderList() {
  return render(<CityListPage effectiveTheme="light" onSelectCity={() => {}} />);
}

describe('saved-city cap in the city list', () => {
  beforeEach(() => {
    useWeatherStore.setState({ entries: {}, fetchWeather: async () => {} });
  });

  it('below the cap: shows the counter and the drag hint, and adding is enabled', () => {
    useFavoriteCitiesStore.setState({ cities: citiesOf(2) });
    renderList();

    expect(screen.getByText(strings.cityList.savedCount(2, MAX_SAVED_CITIES))).toBeInTheDocument();
    expect(screen.getByText(strings.cityList.dragHint)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: strings.addCity.searchLabel })).toBeEnabled();
    expect(screen.getByRole('button', { name: strings.addCity.useMyLocation })).toBeEnabled();
  });

  it('at the cap: disables search and location, and announces the limit', () => {
    useFavoriteCitiesStore.setState({ cities: citiesOf(MAX_SAVED_CITIES) });
    renderList();

    const note = screen.getByText(strings.cityList.limitReached(MAX_SAVED_CITIES));
    expect(note).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByText(strings.cityList.savedCount(MAX_SAVED_CITIES, MAX_SAVED_CITIES))).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: strings.addCity.searchLabel })).toBeDisabled();
    expect(screen.getByRole('button', { name: strings.addCity.useMyLocation })).toBeDisabled();
  });

  it('over the cap (legacy data): keeps every city, blocks adding and says how many to remove', () => {
    const count = MAX_SAVED_CITIES + 3;
    useFavoriteCitiesStore.setState({ cities: citiesOf(count) });
    renderList();

    expect(screen.getAllByRole('button', { name: /View the full forecast/ })).toHaveLength(count);
    expect(screen.getByText(strings.cityList.overLimit(count, MAX_SAVED_CITIES))).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: strings.addCity.searchLabel })).toBeDisabled();
  });
});
