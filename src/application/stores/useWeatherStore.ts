import { create } from 'zustand';
import type { City } from '../../domain/entities/City';
import type { WeatherForecast } from '../../domain/entities/WeatherForecast';
import type { OutfitSuggestion } from '../../domain/entities/OutfitSuggestion';
import { createGetForecastForCity } from '../../domain/usecases/GetForecastForCity';
import { generateOutfitSuggestion } from '../../domain/usecases/GenerateOutfitSuggestion';
import { createOpenWeatherMapAdapter } from '../../data/adapters/OpenWeatherMapAdapter';
import { createUnconfiguredWeatherApiClient } from '../../data/adapters/UnconfiguredWeatherApiClient';
import { createMockWeatherApiClient } from '../../data/adapters/MockWeatherApiClient';
import { createLocalStorageWeatherCache } from '../../data/cache/LocalStorageWeatherCache';
import { appConfig } from '../../config/env';

/**
 * useWeatherStore：整合「各城市天氣資料的載入狀態」的 Application 層狀態（見 ARCHITECTURE.md 2.2）。
 *
 * 依賴注入（DIP，見 RULES.md 1.5）：在此依 appConfig（來自 .env 的 VITE_WEATHER_PROVIDER / VITE_WEATHER_API_KEY）
 * 決定要用哪一個 WeatherApiClient 實作。Domain 用例（GetForecastForCity、GenerateOutfitSuggestion）本身
 * 完全不知道也不需要知道實際用的是 OpenWeatherMap 或其他供應商。
 */

function resolveWeatherApiClient() {
  // 開發專用的假資料通道（見 src/config/env.ts，正式建置一律為 false）
  if (appConfig.useMockWeather) return createMockWeatherApiClient();
  if (appConfig.isWeatherApiConfigured) return createOpenWeatherMapAdapter(appConfig.weatherApiKey);
  return createUnconfiguredWeatherApiClient();
}

const weatherApiClient = resolveWeatherApiClient();

const weatherCache = createLocalStorageWeatherCache();
const getForecastForCity = createGetForecastForCity({ apiClient: weatherApiClient, cache: weatherCache });

export type WeatherLoadStatus = 'idle' | 'loading' | 'success' | 'stale' | 'error';

export interface WeatherEntry {
  status: WeatherLoadStatus;
  forecast: WeatherForecast | null;
  outfitSuggestion: OutfitSuggestion | null;
  error: string | null;
}

const EMPTY_ENTRY: WeatherEntry = {
  status: 'idle',
  forecast: null,
  outfitSuggestion: null,
  error: null,
};

interface WeatherState {
  entries: Record<string, WeatherEntry>;
  fetchWeather: (city: City) => Promise<void>;
  getEntry: (cityId: string) => WeatherEntry;
}

export const useWeatherStore = create<WeatherState>((set, get) => ({
  entries: {},
  getEntry: (cityId: string) => get().entries[cityId] ?? EMPTY_ENTRY,
  fetchWeather: async (city: City) => {
    set((state) => ({
      entries: {
        ...state.entries,
        [city.id]: { ...(state.entries[city.id] ?? EMPTY_ENTRY), status: 'loading' },
      },
    }));

    const result = await getForecastForCity(city);

    if (!result.forecast) {
      set((state) => ({
        entries: {
          ...state.entries,
          [city.id]: { status: 'error', forecast: null, outfitSuggestion: null, error: result.error },
        },
      }));
      return;
    }

    const outfitSuggestion = generateOutfitSuggestion(result.forecast);
    const status: WeatherLoadStatus = result.error ? 'stale' : 'success';

    set((state) => ({
      entries: {
        ...state.entries,
        [city.id]: { status, forecast: result.forecast, outfitSuggestion, error: result.error },
      },
    }));
  },
}));
