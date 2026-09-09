import { afterEach, describe, expect, it, vi } from 'vitest';
import { createOpenMeteoAdapter } from '../../src/data/adapters/OpenMeteoAdapter';
import { createOpenWeatherMapAdapter } from '../../src/data/adapters/OpenWeatherMapAdapter';
import { DEFAULT_FAVORITE_CITIES } from '../../src/shared/constants';

/**
 * Tests for the Open-Meteo adapter, which is the default provider.
 *
 * The riskiest part of this integration is time. With timezone=auto the API returns every timestamp
 * in the city's local zone but with no offset suffix, so naive parsing silently produces a time that
 * is correct only for a viewer sitting in that city. Several cases below pin that down explicitly.
 *
 * The other thing worth proving is that this adapter is a drop-in for the existing ones (LSP), and
 * that it actually supplies the UV index the OpenWeatherMap free tier cannot.
 */

const city = DEFAULT_FAVORITE_CITIES[1]; // Melbourne

/** Melbourne in September: UTC+10, so 36000 seconds. */
const MELBOURNE_OFFSET = 36_000;

const OPEN_METEO_RESPONSE = {
  utc_offset_seconds: MELBOURNE_OFFSET,
  current: {
    time: '2026-09-09T21:15',
    temperature_2m: 11.5,
    relative_humidity_2m: 70,
    apparent_temperature: 7.8,
    is_day: 0,
    weather_code: 2,
    wind_speed_10m: 5.34,
    surface_pressure: 1032.9,
  },
  hourly: {
    time: ['2026-09-09T20:00', '2026-09-09T21:00', '2026-09-09T22:00', '2026-09-09T23:00'],
    temperature_2m: [12.0, 11.5, 11.1, 10.8],
    precipitation_probability: [10, 20, null, 40],
    weather_code: [2, 2, 61, 95],
    is_day: [0, 0, 0, 0],
    uv_index: [0, 0, 0, 0],
  },
  daily: {
    time: ['2026-09-09', '2026-09-10'],
    weather_code: [53, 3],
    temperature_2m_max: [12.8, 14.5],
    temperature_2m_min: [9.8, 8.9],
    precipitation_probability_max: [84, 2],
    uv_index_max: [5.65, 5.7],
    sunrise: ['2026-09-09T06:30', '2026-09-10T06:28'],
    sunset: ['2026-09-09T18:05', '2026-09-10T18:06'],
    wind_speed_10m_max: [7.09, 4.4],
    relative_humidity_2m_mean: [66, 71],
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
      dt_txt: '2026-09-09 12:00:00',
      main: { temp: 14.2, temp_min: 9.8, temp_max: 15.1, humidity: 70 },
      weather: [{ id: 801, main: 'Clouds', description: 'Cloudy', icon: '02d' }],
      wind: { speed: 5 },
      pop: 0.2,
    },
  ],
};

function stubFetch(body: unknown) {
  vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => body }));
}

/** 2026-09-09T21:15 local in Melbourne (UTC+10) is 11:15 UTC the same day. */
const EXPECTED_OBSERVED_AT = Date.parse('2026-09-09T11:15:00Z');

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('createOpenMeteoAdapter', () => {
  it('interprets local timestamps against the reported UTC offset, not the viewer timezone', async () => {
    // This is the whole point of toEpochMs. Date.parse('2026-09-09T21:15') would use whichever zone
    // the test machine happens to be in, so the assertion below would drift by machine.
    stubFetch(OPEN_METEO_RESPONSE);

    const forecast = await createOpenMeteoAdapter(() => 0).getCurrentAndForecast(city, 7);

    expect(forecast.current.observedAt).toBe(EXPECTED_OBSERVED_AT);
    expect(forecast.current.sunrise).toBe(Date.parse('2026-09-08T20:30:00Z'));
    expect(forecast.current.sunset).toBe(Date.parse('2026-09-09T08:05:00Z'));
  });

  it('converts the response into the Domain shape', async () => {
    stubFetch(OPEN_METEO_RESPONSE);

    const forecast = await createOpenMeteoAdapter(() => 0).getCurrentAndForecast(city, 7);

    expect(forecast.cityId).toBe(city.id);
    expect(forecast.current.temperatureC).toBe(11.5);
    expect(forecast.current.feelsLikeC).toBe(7.8);
    expect(forecast.current.humidity).toBe(70);
    expect(forecast.current.pressureHpa).toBe(1032.9);
    // weather_code 2 at night maps to partly cloudy
    expect(forecast.current.condition).toBe('partly-cloudy');
    expect(forecast.current.conditionText).toBe('Partly cloudy');
    expect(forecast.current.isDaytime).toBe(false);
    expect(forecast.daily).toHaveLength(2);
    expect(forecast.daily[0]).toMatchObject({ date: '2026-09-09', maxTemperatureC: 12.8, minTemperatureC: 9.8 });
  });

  it('requests wind in m/s so no conversion is needed', async () => {
    // WeatherAPI.com returns km/h and has to be converted; asking Open-Meteo for m/s directly means
    // one less place a unit bug can hide.
    stubFetch(OPEN_METEO_RESPONSE);

    const forecast = await createOpenMeteoAdapter(() => 0).getCurrentAndForecast(city, 7);

    expect(forecast.current.windSpeedMs).toBe(5.34);
    expect(forecast.daily[0].windSpeedMs).toBe(7.09);
  });

  it('supplies the UV index that the OpenWeatherMap free tier cannot', async () => {
    // Three outfit rules depend on UV. Against OpenWeatherMap they could never fire on live data.
    stubFetch(OPEN_METEO_RESPONSE);

    const forecast = await createOpenMeteoAdapter(() => 0).getCurrentAndForecast(city, 7);

    expect(forecast.current.uvIndex).toBe(5.65);
    expect(forecast.daily[0].uvIndex).toBe(5.65);
    expect(forecast.daily[1].uvIndex).toBe(5.7);
  });

  it('maps WMO codes onto the Domain conditions', async () => {
    stubFetch(OPEN_METEO_RESPONSE);

    const forecast = await createOpenMeteoAdapter(() => 0).getCurrentAndForecast(city, 7);
    const hourlyConditions = forecast.hourly.map((entry) => entry.condition);

    // 2 -> partly cloudy, 61 -> light rain, 95 -> thunderstorm
    expect(hourlyConditions).toContain('partly-cloudy');
    expect(hourlyConditions).toContain('light-rain');
    expect(hourlyConditions).toContain('thunderstorm');
    // 53 (drizzle) for today, 3 (overcast) for tomorrow
    expect(forecast.daily[0].condition).toBe('light-rain');
    expect(forecast.daily[1].condition).toBe('cloudy');
  });

  it('starts the hourly window at the current hour, not at midnight', async () => {
    // The API returns whole local days, so the already-elapsed part of today would be misleading.
    stubFetch(OPEN_METEO_RESPONSE);
    const now = Date.parse('2026-09-09T11:15:00Z'); // 21:15 local

    const forecast = await createOpenMeteoAdapter(() => now).getCurrentAndForecast(city, 7);

    expect(forecast.hourly[0].time).toBe(Date.parse('2026-09-09T11:00:00Z')); // the 21:00 local slot
    expect(forecast.hourly).toHaveLength(3);
  });

  it('turns nulls into undefined rather than zero', async () => {
    // Open-Meteo uses null for "no value". Coercing that to 0 would read as "0% chance of rain",
    // which is a claim the data does not make.
    stubFetch(OPEN_METEO_RESPONSE);

    const forecast = await createOpenMeteoAdapter(() => 0).getCurrentAndForecast(city, 7);
    const withNullProbability = forecast.hourly.find((entry) => entry.time === Date.parse('2026-09-09T12:00:00Z'));

    expect(withNullProbability?.precipitationProbability).toBeUndefined();
  });

  it('calls only our own /api/weather proxy, with no key and no direct Open-Meteo host', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      urls.push(url);
      return { ok: true, status: 200, json: async () => OPEN_METEO_RESPONSE };
    });

    await createOpenMeteoAdapter().getCurrentAndForecast(city, 7);

    // One request answers current, hourly and daily - OpenWeatherMap needs two
    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain('/api/weather?');
    expect(urls[0]).toContain('provider=openmeteo');
    expect(urls[0]).not.toContain('open-meteo.com');
    expect(urls[0]).not.toMatch(/key=|appid=/);
  });
});

describe('LSP: Open-Meteo is a drop-in for the existing adapters', () => {
  it('returns the same WeatherForecast shape as OpenWeatherMap for the same city', async () => {
    stubFetch(OPEN_METEO_RESPONSE);
    const fromOpenMeteo = await createOpenMeteoAdapter(() => 0).getCurrentAndForecast(city, 7);

    vi.stubGlobal('fetch', async (url: string) => ({
      ok: true,
      status: 200,
      json: async () => (url.includes('op=forecast') ? OWM_FORECAST : OWM_CURRENT),
    }));
    const fromOpenWeatherMap = await createOpenWeatherMapAdapter().getCurrentAndForecast(city, 7);

    expect(Object.keys(fromOpenMeteo).sort()).toEqual(Object.keys(fromOpenWeatherMap).sort());
    expect(Object.keys(fromOpenMeteo.current).sort()).toEqual(Object.keys(fromOpenWeatherMap.current).sort());
    expect(Object.keys(fromOpenMeteo.daily[0]).sort()).toEqual(Object.keys(fromOpenWeatherMap.daily[0]).sort());

    for (const forecast of [fromOpenMeteo, fromOpenWeatherMap]) {
      expect(forecast.cityId).toBe(city.id);
      expect(forecast.isStale).toBe(false);
      expect(Array.isArray(forecast.hourly)).toBe(true);
    }
  });
});
