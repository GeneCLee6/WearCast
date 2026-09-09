import type { City } from '../../domain/entities/City';
import type { HourlyForecast, WeatherCondition, WeatherForecast } from '../../domain/entities/WeatherForecast';
import type { WeatherApiClient } from '../../domain/interfaces/WeatherApiClient';

/**
 * MockWeatherApiClient: a development and test adapter implementing WeatherApiClient from fixtures.
 * MockWeatherApiClient: a fixture-backed WeatherApiClient used only for local dev + tests.
 *
 * Two uses only, and production never reaches this path:
 * 1. Before a local API key exists, `VITE_USE_MOCK_WEATHER=true npm run dev` renders a populated UI.
 * 2. Component tests inject fixtures instead of hitting the network (see tests/presentation/).
 *
 * It doubles as a practical LSP check (RULES.md 1.3): the mock returns exactly the same
 * WeatherForecast shape as OpenWeatherMapAdapter, so nothing above it - GetForecastForCity, the
 * store, the UI - ever asks whether the data is mocked.
 */

const CONDITION_CYCLE: WeatherCondition[] = ['clear-day', 'partly-cloudy', 'cloudy', 'light-rain', 'heavy-rain'];
const CONDITION_TEXT = ['Clear', 'Partly cloudy', 'Overcast', 'Light showers', 'Heavy rain'];

/** Derive stable but varied fixtures from the city id, so different cities do not all render the
    same colour and the same advice */
function seedFromCityId(cityId: string): number {
  let seed = 0;
  for (const char of cityId) seed = (seed * 31 + char.charCodeAt(0)) % 997;
  return seed;
}

function buildDaily(baseDate: Date, dayOffset: number, baseTempC: number) {
  const date = new Date(baseDate);
  date.setDate(date.getDate() + dayOffset);
  const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const swing = 6 + ((dayOffset * 3) % 7);
  return {
    date: iso,
    maxTemperatureC: baseTempC + swing / 2,
    minTemperatureC: baseTempC - swing / 2,
    condition: CONDITION_CYCLE[dayOffset % CONDITION_CYCLE.length],
    conditionText: CONDITION_TEXT[dayOffset % CONDITION_TEXT.length],
    precipitationProbability: (dayOffset * 23) % 100,
    humidity: 55 + ((dayOffset * 7) % 40),
    windSpeedMs: 2 + ((dayOffset * 3) % 9),
    uvIndex: (dayOffset * 2) % 11,
  };
}

/** Eight entries at three-hour spacing, matching the real granularity of the OpenWeatherMap free tier */
function buildHourly(nowMs: number, baseTempC: number, seed: number): HourlyForecast[] {
  const start = new Date(nowMs);
  start.setMinutes(0, 0, 0);

  return Array.from({ length: 8 }, (_, index) => {
    const time = start.getTime() + index * 3 * 60 * 60 * 1000;
    const hourOfDay = new Date(time).getHours();
    // Vary temperature across the day so the curve reads like a real forecast
    const dayCurve = Math.sin(((hourOfDay - 9) / 24) * Math.PI * 2) * 4;
    const isDay = hourOfDay >= 6 && hourOfDay < 18;
    const condition = CONDITION_CYCLE[(seed + index) % CONDITION_CYCLE.length];

    return {
      time,
      temperatureC: Math.round((baseTempC + dayCurve) * 10) / 10,
      condition: condition === 'clear-day' && !isDay ? 'clear-night' : condition,
      precipitationProbability: (seed + index * 13) % 100,
    };
  });
}

/**
 * Create the mock adapter. `now` is injectable so tests get predictable dates.
 */
export function createMockWeatherApiClient(now: () => number = () => Date.now()): WeatherApiClient {
  return {
    async getCurrentAndForecast(city: City, days: number): Promise<WeatherForecast> {
      const seed = seedFromCityId(city.id);
      const baseTempC = 8 + (seed % 24);
      const nowMs = now();
      const baseDate = new Date(nowMs);
      const startOfDay = new Date(nowMs);
      startOfDay.setHours(0, 0, 0, 0);

      return {
        cityId: city.id,
        // Fixtures pretend to be UTC, so clock times render the same on every machine
        utcOffsetSeconds: 0,
        current: {
          observedAt: nowMs,
          temperatureC: baseTempC,
          feelsLikeC: baseTempC - 1,
          condition: seed % 2 === 0 ? 'clear-day' : 'light-rain',
          conditionText: seed % 2 === 0 ? 'Clear' : 'Light showers',
          humidity: 55 + (seed % 40),
          windSpeedMs: 1 + (seed % 11),
          uvIndex: seed % 11,
          precipitationProbability: seed % 100,
          isDaytime: true,
          sunrise: startOfDay.getTime() + 6.5 * 60 * 60 * 1000,
          sunset: startOfDay.getTime() + 18.5 * 60 * 60 * 1000,
          pressureHpa: 1005 + (seed % 25),
        },
        daily: Array.from({ length: days }, (_, index) => buildDaily(baseDate, index, baseTempC)),
        hourly: buildHourly(nowMs, baseTempC, seed),
        fetchedAt: nowMs,
        isStale: false,
      };
    },
  };
}
