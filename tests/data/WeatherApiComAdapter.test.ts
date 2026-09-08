import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWeatherApiComAdapter, mapWeatherApiComConditionCode } from '../../src/data/adapters/WeatherApiComAdapter';
import { createOpenWeatherMapAdapter } from '../../src/data/adapters/OpenWeatherMapAdapter';
import { DEFAULT_FAVORITE_CITIES } from '../../src/shared/constants';

/**
 * 第二個供應商 Adapter 的測試（PRD.md 第 7 節 v1.2：驗證架構可替換性）。
 *
 * 這裡真正要驗證的不只是「欄位有沒有轉對」，而是 ARCHITECTURE.md / RULES.md 承諾的 LSP：
 * 兩個 Adapter 必須可以互相替換，回傳同樣形狀的 WeatherForecast，上層不需要任何供應商判斷。
 */

const city = DEFAULT_FAVORITE_CITIES[1]; // 墨爾本

const WEATHERAPI_RESPONSE = {
  current: {
    last_updated_epoch: 1_757_000_000,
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
  weather: [{ id: 801, main: 'Clouds', description: '多雲', icon: '02d' }],
  wind: { speed: 5 },
  sys: { sunrise: 1_756_900_000, sunset: 1_757_100_000 },
};

const OWM_FORECAST = {
  list: [
    {
      dt: 1_757_000_000,
      dt_txt: '2026-09-08 12:00:00',
      main: { temp: 15, temp_min: 8.4, temp_max: 17.1, humidity: 68 },
      weather: [{ id: 501, main: 'Rain', description: '中雨', icon: '10d' }],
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
  it('晴天會依日夜回傳 clear-day / clear-night', () => {
    expect(mapWeatherApiComConditionCode(1000, true)).toBe('clear-day');
    expect(mapWeatherApiComConditionCode(1000, false)).toBe('clear-night');
  });

  it('把各供應商專屬代碼映射到 Domain 的天氣狀況', () => {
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
  it('把 WeatherAPI.com 的原始回應轉成 Domain 的 WeatherForecast', async () => {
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

  it('風速由 km/h 換算成 Domain 統一使用的 m/s', async () => {
    stubFetch(() => WEATHERAPI_RESPONSE);
    const forecast = await createWeatherApiComAdapter().getCurrentAndForecast(city, 7);

    expect(forecast.current.windSpeedMs).toBeCloseTo(5, 5); // 18 km/h = 5 m/s
    expect(forecast.daily[0].windSpeedMs).toBeCloseTo(10, 5); // 36 km/h = 10 m/s
  });

  it('供應商沒提供的欄位回傳 undefined，不用假資料頂替（LSP）', async () => {
    stubFetch(() => WEATHERAPI_RESPONSE);
    const forecast = await createWeatherApiComAdapter().getCurrentAndForecast(city, 7);

    expect(forecast.current.precipitationProbability).toBeUndefined();
    expect(forecast.daily[1].humidity).toBeUndefined();
    expect(forecast.daily[1].windSpeedMs).toBeUndefined();
    expect(forecast.daily[1].uvIndex).toBeUndefined();
  });

  it('只呼叫自家的 /api/weather 代理，不直接打 WeatherAPI.com，也不帶任何金鑰', async () => {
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

describe('LSP：兩個 Adapter 可互相替換', () => {
  it('對相同城市回傳結構完全相同的 WeatherForecast（同樣的頂層與 current 欄位集合）', async () => {
    stubFetch(() => WEATHERAPI_RESPONSE);
    const fromWeatherApiCom = await createWeatherApiComAdapter().getCurrentAndForecast(city, 7);

    stubFetch((url) => (url.includes('op=forecast') ? OWM_FORECAST : OWM_CURRENT));
    const fromOpenWeatherMap = await createOpenWeatherMapAdapter().getCurrentAndForecast(city, 7);

    expect(Object.keys(fromWeatherApiCom).sort()).toEqual(Object.keys(fromOpenWeatherMap).sort());
    expect(Object.keys(fromWeatherApiCom.current).sort()).toEqual(Object.keys(fromOpenWeatherMap.current).sort());
    expect(Object.keys(fromWeatherApiCom.daily[0]).sort()).toEqual(Object.keys(fromOpenWeatherMap.daily[0]).sort());

    // 兩者都必須是 Domain 定義的形狀，上層不需要任何 provider 判斷
    for (const forecast of [fromWeatherApiCom, fromOpenWeatherMap]) {
      expect(forecast.cityId).toBe(city.id);
      expect(forecast.isStale).toBe(false);
      expect(typeof forecast.current.temperatureC).toBe('number');
      expect(typeof forecast.current.isDaytime).toBe('boolean');
    }
  });
});
