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
      conditionText: '晴朗',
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
  it('快取有效時直接回傳快取資料，不呼叫 API', async () => {
    const cachedForecast = makeForecast({ isStale: false });
    const cache = createFakeCache({ data: cachedForecast, expiresAt: Date.now() + 60_000 });
    const apiClient: WeatherApiClient = { getCurrentAndForecast: vi.fn() };

    const getForecastForCity = createGetForecastForCity({ apiClient, cache });
    const result = await getForecastForCity(city);

    expect(result.forecast).toEqual(cachedForecast);
    expect(result.error).toBeNull();
    expect(apiClient.getCurrentAndForecast).not.toHaveBeenCalled();
  });

  it('快取過期時呼叫 API 並寫入新快取', async () => {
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

  it('API 失敗但有快取時，回傳快取資料並標記 isStale 與錯誤訊息', async () => {
    const cachedForecast = makeForecast();
    const cache = createFakeCache({ data: cachedForecast, expiresAt: Date.now() - 1000 });
    const apiClient: WeatherApiClient = {
      getCurrentAndForecast: vi.fn().mockRejectedValue(new Error('已達 API 查詢上限')),
    };

    const getForecastForCity = createGetForecastForCity({ apiClient, cache });
    const result = await getForecastForCity(city);

    expect(result.forecast?.isStale).toBe(true);
    expect(result.error).toBe('已達 API 查詢上限');
  });

  it('API 失敗且完全無快取時，回傳 null forecast 與明確錯誤訊息', async () => {
    const cache = createFakeCache(null);
    const apiClient: WeatherApiClient = {
      getCurrentAndForecast: vi.fn().mockRejectedValue(new Error('尚未設定天氣 API Key')),
    };

    const getForecastForCity = createGetForecastForCity({ apiClient, cache });
    const result = await getForecastForCity(city);

    expect(result.forecast).toBeNull();
    expect(result.error).toBe('尚未設定天氣 API Key');
  });
});
