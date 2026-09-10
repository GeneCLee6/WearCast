import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from '../../src/App';
import { useFavoriteCitiesStore } from '../../src/application/stores/useFavoriteCitiesStore';
import { useWeatherStore } from '../../src/application/stores/useWeatherStore';
import { DEFAULT_FAVORITE_CITIES } from '../../src/shared/constants';
import { strings } from '../../src/presentation/strings';

/**
 * Tests for routing and the full-page layout (PRD.md 7, v1.2: shareable per-city deep links;
 * DESIGN.md 3.0: the responsive layout).
 *
 * These cover the two things the old useState screen switch could not do: opening a city straight
 * from a URL, and the URL changing when a city is selected so it can be copied or bookmarked.
 *
 * Note: jsdom does not apply media queries, so the sidebar and the main area are always both in the
 * DOM - which is exactly the wide-screen behaviour. The narrow-screen "one or the other" is done in
 * CSS from data-view, so these tests assert that data-view reflects the current view instead.
 */

const hsinchu = DEFAULT_FAVORITE_CITIES[0];
const melbourne = DEFAULT_FAVORITE_CITIES[1];
const viewLabel = (city: { nameEn: string }) => strings.cityList.viewCityLabel(city.nameEn);

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe('App routing', () => {
  beforeEach(() => {
    useFavoriteCitiesStore.setState({ cities: DEFAULT_FAVORITE_CITIES });
    useWeatherStore.setState({ entries: {}, fetchWeather: async () => {} });
  });

  it('the root path shows the city list', async () => {
    renderAt('/');
    expect(await screen.findByRole('button', { name: viewLabel(hsinchu) })).toBeInTheDocument();
  });

  it('opening /city/<id> directly shows that city detail (deep link)', async () => {
    const { container } = renderAt(`/city/${encodeURIComponent(melbourne.id)}`);

    expect(await screen.findByText(strings.detail.back)).toBeInTheDocument();
    // The detail heading (h2) names the city. Since the redesign the sidebar has an h2 too
    // (Saved cities), so the query has to include the name and cannot match on level alone.
    expect(screen.getByRole('heading', { level: 2, name: melbourne.nameEn })).toBeInTheDocument();
    expect(container.querySelector('.app')).toHaveAttribute('data-view', 'detail');
  });

  it('the sidebar and the detail content coexist in the wide layout (DESIGN.md 3.0)', async () => {
    const { container } = renderAt(`/city/${encodeURIComponent(melbourne.id)}`);

    await screen.findByText(strings.detail.back);
    expect(container.querySelector('.app__sidebar')).toBeInTheDocument();
    expect(container.querySelector('.app__main')).toBeInTheDocument();
    // That city's card in the sidebar is marked as the current one
    expect(screen.getByRole('button', { name: viewLabel(melbourne) })).toHaveAttribute('aria-current', 'page');
  });

  it('with no city selected the main area shows guidance rather than blank space', async () => {
    const { container } = renderAt('/');

    expect(await screen.findByText(strings.detail.emptyTitle)).toBeInTheDocument();
    expect(container.querySelector('.app')).toHaveAttribute('data-view', 'list');
  });

  it('selecting a city navigates to that city URL', async () => {
    const { container } = renderAt('/');

    await userEvent.click(await screen.findByRole('button', { name: viewLabel(melbourne) }));

    await waitFor(() => expect(screen.getByText(strings.detail.back)).toBeInTheDocument());
    expect(container.querySelector('.app')).toHaveAttribute('data-view', 'detail');
  });

  it('an unknown URL falls back to the list rather than a blank screen', async () => {
    renderAt('/this/does/not/exist');
    expect(await screen.findByRole('button', { name: viewLabel(hsinchu) })).toBeInTheDocument();
  });
});
