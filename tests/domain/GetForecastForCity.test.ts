import { describe, expect, it, vi } from 'vitest';
import { createGetForecastForCity } from '../../src/domain/usecases/GetForecastForCity';
import type { WeatherApiClient } from '../../src/domain/interfaces/WeatherApiClient';
import type { CachedWeather, WeatherCache } from '../../src/domain/interfaces/WeatherCache';
import type { WeatherForecast } from '../../src/domain/entities/WeatherForecast';
import { DEFAULT_FAVORITE_CITIES } from '../../src/shared/constants';

const city = DEFAULT_FAVORITE_CITIES[0];

function makeForecast(overrides: Partial<WeatherForecast> = {}): WeatherForecast {
  return {
    cityId: city.id,
    current: {
      observedAt: Date.now(),
      temperatureC: 22,
      condition: 'clear-day',
      conditionText: 'Clear',
      isDaytime: true,
    },
    daily: [],
    fetchedAt: Date.now(),
    isStale: false,
    ...overrides,
  };
}

function createFakeCache(initial: CachedWeather | null = null): WeatherCache {
  let store = initial;
  return {
    get: () => store,
    set: (_cityId, data, expiresAt) => {
      store = { data, expiresAt };
    },
  };
}

describe('GetForecastForCity', () => {
  it('returns cached data without calling the API while the cache is valid', async () => {
    const cachedForecast = makeForecast({ isStale: false });
    const cache = createFakeCache({ data: cachedForecast, expiresAt: Date.now() + 60_000 });
    const apiClient: WeatherApiClient = { getCurrentAndForecast: vi.fn() };

    const getForecastForCity = createGetForecastForCity({ apiClient, cache });
    const result = await getForecastForCity(city);

    expect(result.forecast).toEqual(cachedForecast);
    expect(result.error).toBeNull();
    expect(apiClient.getCurrentAndForecast).not.toHaveBeenCalled();
  });

  it('calls the API and writes a fresh cache entry once the cache expires', async () => {
    const staleCached = makeForecast();
    const cache = createFakeCache({ data: staleCached, expiresAt: Date.now() - 1000 });
    const freshForecast = makeForecast({ current: { ...staleCached.current, temperatureC: 30 } });
    const apiClient: WeatherApiClient = {
      getCurrentAndForecast: vi.fn().mockResolvedValue(freshForecast),
    };

    const getForecastForCity = createGetForecastForCity({ apiClient, cache });
    const result = await getForecastForCity(city);

    expect(result.forecast?.current.temperatureC).toBe(30);
    expect(result.error).toBeNull();
    expect(apiClient.getCurrentAndForecast).toHaveBeenCalledTimes(1);
  });

  it('falls back to cached data flagged isStale, with the error message, when the API fails', async () => {
    const cachedForecast = makeForecast();
    const cache = createFakeCache({ data: cachedForecast, expiresAt: Date.now() - 1000 });
    const apiClient: WeatherApiClient = {
      getCurrentAndForecast: vi.fn().mockRejectedValue(new Error('API rate limit reached')),
    };

    const getForecastForCity = createGetForecastForCity({ apiClient, cache });
    const result = await getForecastForCity(city);

    expect(result.forecast?.isStale).toBe(true);
    expect(result.error).toBe('API rate limit reached');
  });

  it('returns a null forecast and an explicit error when the API fails with no cache at all', async () => {
    const cache = createFakeCache(null);
    const apiClient: WeatherApiClient = {
      getCurrentAndForecast: vi.fn().mockRejectedValue(new Error('No weather API key configured')),
    };

    const getForecastForCity = createGetForecastForCity({ apiClient, cache });
    const result = await getForecastForCity(city);

    expect(result.forecast).toBeNull();
    expect(result.error).toBe('No weather API key configured');
  });
});
