import { create } from 'zustand';
import type { City } from '../../domain/entities/City';
import type { WeatherForecast } from '../../domain/entities/WeatherForecast';
import type { OutfitSuggestion } from '../../domain/entities/OutfitSuggestion';
import { createGetForecastForCity } from '../../domain/usecases/GetForecastForCity';
import { generateOutfitSuggestion } from '../../domain/usecases/GenerateOutfitSuggestion';
import { createOpenMeteoAdapter } from '../../data/adapters/OpenMeteoAdapter';
import { createOpenWeatherMapAdapter } from '../../data/adapters/OpenWeatherMapAdapter';
import { createWeatherApiComAdapter } from '../../data/adapters/WeatherApiComAdapter';
import { createMockWeatherApiClient } from '../../data/adapters/MockWeatherApiClient';
import { createLocalStorageWeatherCache } from '../../data/cache/LocalStorageWeatherCache';
import { appConfig } from '../../config/env';

/**
 * useWeatherStore: Application-layer state assembling per-city weather and its loading status
 * (ARCHITECTURE.md 2.2).
 *
 * Dependency injection (DIP, RULES.md 1.5): this is where appConfig - ultimately
 * VITE_WEATHER_PROVIDER from .env - selects the WeatherApiClient implementation. The Domain use
 * cases (GetForecastForCity, GenerateOutfitSuggestion) neither know nor need to know whether
 * OpenWeatherMap or another vendor is behind it.
 *
 * Note: no adapter holds an API key. The server-side /api/weather proxy adds it (see
 * api/_weatherProxy.ts). A missing server key comes back as a 503 with an explicit message and
 * follows the ordinary error path, so the client needs no special case for it.
 */

/**
 * Select the adapter from configuration. This is the only place in the project that knows which
 * provider is active. Adding one means adding a line to this table; Domain and Presentation are
 * untouched (OCP).
 */
function resolveWeatherApiClient() {
  // The development-only fixture path (see src/config/env.ts; always false in production builds)
  if (appConfig.useMockWeather) return createMockWeatherApiClient();

  switch (appConfig.weatherProvider) {
    case 'weatherapi':
      return createWeatherApiComAdapter();
    case 'openweathermap':
      return createOpenWeatherMapAdapter();
    case 'openmeteo':
    default:
      return createOpenMeteoAdapter();
  }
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
