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
 * CityListPage 的元件測試：驗證 Presentation 層確實只從 Application 層的 store 取資料，
 * 並且核心賣點「預設城市新竹 + 墨爾本」會出現在畫面上（見 CLAUDE.md 核心賣點）。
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

// store 是模組單例，測試中會替換 fetchWeather，因此先留一份原始實作以便每個案例還原
const realFetchWeather = useWeatherStore.getState().fetchWeather;

describe('CityListPage', () => {
  beforeEach(() => {
    useFavoriteCitiesStore.setState({ cities: DEFAULT_FAVORITE_CITIES });
    useWeatherStore.setState({ entries: {}, fetchWeather: realFetchWeather });
  });

  it('渲染預設常用城市（Hsinchu、Melbourne），且順序與 store 一致', async () => {
    useWeatherStore.setState({ entries: await seedSuccessEntries() });

    render(<CityListPage effectiveTheme="light" onSelectCity={() => {}} />);

    const cardNames = screen.getAllByText(/^(Hsinchu|Melbourne)$/).map((el) => el.textContent);
    expect(cardNames).toEqual(['Hsinchu', 'Melbourne']);
  });

  it('點擊城市卡片會把該城市 id 交給 onSelectCity', async () => {
    useWeatherStore.setState({ entries: await seedSuccessEntries() });
    const selected: string[] = [];

    render(<CityListPage effectiveTheme="light" onSelectCity={(id) => selected.push(id)} />);
    await userEvent.click(
      screen.getByRole('button', { name: strings.cityList.viewCityLabel(DEFAULT_FAVORITE_CITIES[1].nameEn) }),
    );

    expect(selected).toEqual([DEFAULT_FAVORITE_CITIES[1].id]);
  });

  it('對每個尚未載入（idle）的城市各觸發一次天氣載入', async () => {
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

  it('載入失敗時每張卡片顯示明確錯誤訊息，而不是白畫面', async () => {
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
