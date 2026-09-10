import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWeatherApiComAdapter, mapWeatherApiComConditionCode } from '../../src/data/adapters/WeatherApiComAdapter';
import { createOpenWeatherMapAdapter } from '../../src/data/adapters/OpenWeatherMapAdapter';
import { DEFAULT_FAVORITE_CITIES } from '../../src/shared/constants';

/**
 * Tests for the second provider adapter (PRD.md section 7, v1.2: proving the architecture really is
 * replaceable).
 *
 * What matters here is not only that fields convert correctly, but the LSP promise made in
 * ARCHITECTURE.md and RULES.md: the two adapters must be interchangeable, returning the same
 * WeatherForecast shape, with no provider check anywhere above them.
 */

const city = DEFAULT_FAVORITE_CITIES[1]; // Melbourne

const WEATHERAPI_RESPONSE = {
  current: {
    last_updated_epoch: 1_757_000_000,
    last_updated: '2026-09-04 22:53',
    temp_c: 14.2,
    feelslike_c: 12.8,
    is_day: 1 as const,
    condition: { text: 'Partly cloudy', code: 1003 },
    wind_kph: 18,
    humidity: 72,
    uv: 4,
  },
  forecast: {
    forecastday: [
      {
        date: '2026-09-08',
        day: {
          maxtemp_c: 17.1,
          mintemp_c: 8.4,
          avghumidity: 68,
          maxwind_kph: 36,
          daily_chance_of_rain: 80,
          uv: 4,
          condition: { text: 'Heavy rain', code: 1195 },
        },
      },
      {
        date: '2026-09-09',
        day: {
          maxtemp_c: 15.0,
          mintemp_c: 7.2,
          daily_chance_of_rain: 20,
          condition: { text: 'Sunny', code: 1000 },
        },
      },
    ],
  },
};

const OWM_CURRENT = {
  dt: 1_757_000_000,
  main: { temp: 14.2, feels_like: 12.8, humidity: 72 },
  weather: [{ id: 801, main: 'Clouds', description: 'Cloudy', icon: '02d' }],
  wind: { speed: 5 },
  sys: { sunrise: 1_756_900_000, sunset: 1_757_100_000 },
};

const OWM_FORECAST = {
  list: [
    {
      dt: 1_757_000_000,
      dt_txt: '2026-09-08 12:00:00',
      main: { temp: 15, temp_min: 8.4, temp_max: 17.1, humidity: 68 },
      weather: [{ id: 501, main: 'Rain', description: 'Moderate rain', icon: '10d' }],
      wind: { speed: 10 },
      pop: 0.8,
    },
  ],
};

function stubFetch(bodyForUrl: (url: string) => unknown) {
  vi.stubGlobal('fetch', async (url: string) => ({
    ok: true,
    status: 200,
    json: async () => bodyForUrl(url),
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('mapWeatherApiComConditionCode', () => {
  it('maps clear weather to clear-day or clear-night depending on the time of day', () => {
    expect(mapWeatherApiComConditionCode(1000, true)).toBe('clear-day');
    expect(mapWeatherApiComConditionCode(1000, false)).toBe('clear-night');
  });

  it('maps vendor-specific codes onto the Domain conditions', () => {
    expect(mapWeatherApiComConditionCode(1003, true)).toBe('partly-cloudy');
    expect(mapWeatherApiComConditionCode(1009, true)).toBe('cloudy');
    expect(mapWeatherApiComConditionCode(1195, true)).toBe('heavy-rain');
    expect(mapWeatherApiComConditionCode(1063, true)).toBe('light-rain');
    expect(mapWeatherApiComConditionCode(1276, true)).toBe('thunderstorm');
    expect(mapWeatherApiComConditionCode(1213, true)).toBe('snow');
    expect(mapWeatherApiComConditionCode(1135, true)).toBe('fog');
    expect(mapWeatherApiComConditionCode(9999, true)).toBe('unknown');
  });
});

describe('createWeatherApiComAdapter', () => {
  it('converts a raw WeatherAPI.com response into a Domain WeatherForecast', async () => {
    stubFetch(() => WEATHERAPI_RESPONSE);
    const forecast = await createWeatherApiComAdapter().getCurrentAndForecast(city, 7);

    expect(forecast.cityId).toBe(city.id);
    expect(forecast.current.temperatureC).toBe(14.2);
    expect(forecast.current.condition).toBe('partly-cloudy');
    expect(forecast.current.isDaytime).toBe(true);
    expect(forecast.daily).toHaveLength(2);
    expect(forecast.daily[0]).toMatchObject({
      date: '2026-09-08',
      maxTemperatureC: 17.1,
      minTemperatureC: 8.4,
      condition: 'heavy-rain',
      precipitationProbability: 80,
    });
  });

  it('converts wind speed from km/h into the m/s the Domain uses', async () => {
    stubFetch(() => WEATHERAPI_RESPONSE);
    const forecast = await createWeatherApiComAdapter().getCurrentAndForecast(city, 7);

    expect(forecast.current.windSpeedMs).toBeCloseTo(5, 5); // 18 km/h = 5 m/s
    expect(forecast.daily[0].windSpeedMs).toBeCloseTo(10, 5); // 36 km/h = 10 m/s
  });

  it('returns undefined for fields the vendor does not provide, never a substitute (LSP)', async () => {
    stubFetch(() => WEATHERAPI_RESPONSE);
    const forecast = await createWeatherApiComAdapter().getCurrentAndForecast(city, 7);

    expect(forecast.current.precipitationProbability).toBeUndefined();
    expect(forecast.daily[1].humidity).toBeUndefined();
    expect(forecast.daily[1].windSpeedMs).toBeUndefined();
    expect(forecast.daily[1].uvIndex).toBeUndefined();
  });

  it('calls only our own /api/weather proxy - never WeatherAPI.com directly, and never with a key', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      urls.push(url);
      return { ok: true, status: 200, json: async () => WEATHERAPI_RESPONSE };
    });

    await createWeatherApiComAdapter().getCurrentAndForecast(city, 7);

    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain('/api/weather?');
    expect(urls[0]).toContain('provider=weatherapi');
    expect(urls[0]).not.toContain('weatherapi.com');
    expect(urls[0]).not.toMatch(/key=|appid=/);
  });
});

describe('LSP: the two adapters are interchangeable', () => {
  it('returns structurally identical WeatherForecasts for the same city (same top-level and current field sets)', async () => {
    stubFetch(() => WEATHERAPI_RESPONSE);
    const fromWeatherApiCom = await createWeatherApiComAdapter().getCurrentAndForecast(city, 7);

    stubFetch((url) => (url.includes('op=forecast') ? OWM_FORECAST : OWM_CURRENT));
    const fromOpenWeatherMap = await createOpenWeatherMapAdapter().getCurrentAndForecast(city, 7);

    expect(Object.keys(fromWeatherApiCom).sort()).toEqual(Object.keys(fromOpenWeatherMap).sort());
    expect(Object.keys(fromWeatherApiCom.current).sort()).toEqual(Object.keys(fromOpenWeatherMap.current).sort());
    expect(Object.keys(fromWeatherApiCom.daily[0]).sort()).toEqual(Object.keys(fromOpenWeatherMap.daily[0]).sort());

    // Both must match the Domain shape, so nothing above them needs a provider check
    for (const forecast of [fromWeatherApiCom, fromOpenWeatherMap]) {
      expect(forecast.cityId).toBe(city.id);
      expect(forecast.isStale).toBe(false);
      expect(typeof forecast.current.temperatureC).toBe('number');
      expect(typeof forecast.current.isDaytime).toBe('boolean');
    }
  });
});
