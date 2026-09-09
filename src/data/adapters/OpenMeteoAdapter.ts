import type { City } from '../../domain/entities/City';
import type {
  CurrentWeather,
  DailyForecast,
  HourlyForecast,
  WeatherCondition,
  WeatherForecast,
} from '../../domain/entities/WeatherForecast';
import type { WeatherApiClient } from '../../domain/interfaces/WeatherApiClient';
import { fetchViaWeatherProxy } from './weatherProxyClient';

/**
 * OpenMeteoAdapter: the third WeatherApiClient implementation, and the default provider.
 *
 * Why it is the default, despite OpenWeatherMap already working:
 * - **Hourly resolution.** OpenWeatherMap's free tier is one entry per three hours, which is too
 *   coarse to draw a believable temperature curve. Open-Meteo returns genuine hourly data.
 * - **Forecast length.** Up to 16 days rather than the ~5 the free 3-hourly endpoint aggregates to.
 * - **UV index.** OpenWeatherMap's free endpoints omit it entirely, which meant three of the outfit
 *   rules could never fire against live data - they only ever appeared in mock mode. Open-Meteo
 *   supplies both hourly and daily UV, so those rules finally do something.
 * - **No API key.** Nothing to obtain, rotate, leak or pay for.
 *
 * What it does not do: Open-Meteo has no reverse geocoding endpoint. That is not a problem here
 * because geocoding was deliberately kept out of WeatherApiClient (ISP, RULES.md 1.4), so city
 * search and "use my current location" keep running through OpenWeatherMapGeocoding regardless of
 * which provider serves the weather.
 *
 * Like every other adapter this holds no credential and calls only our own /api/weather proxy.
 * Open-Meteo needs no key, but routing through the proxy anyway keeps one code path for all
 * providers and leaves the upstream host allow-list in a single place.
 */

/** The subset of the Open-Meteo response this adapter asks for. */
interface OpenMeteoResponse {
  /**
   * Seconds to add to UTC to get the city's local time. Open-Meteo returns every timestamp as a
   * local ISO string with no offset ("2026-09-09T21:15"), so this value is the only way to turn
   * them into a correct instant - see toEpochMs.
   */
  utc_offset_seconds: number;
  current?: {
    time: string;
    temperature_2m: number;
    relative_humidity_2m?: number;
    apparent_temperature?: number;
    is_day?: number;
    weather_code: number;
    wind_speed_10m?: number;
    surface_pressure?: number;
  };
  hourly?: {
    time: string[];
    temperature_2m: number[];
    precipitation_probability?: (number | null)[];
    weather_code: number[];
    is_day?: number[];
    uv_index?: (number | null)[];
  };
  daily?: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_probability_max?: (number | null)[];
    uv_index_max?: (number | null)[];
    sunrise?: string[];
    sunset?: string[];
    wind_speed_10m_max?: (number | null)[];
    relative_humidity_2m_mean?: (number | null)[];
  };
}

/** How many hourly entries to keep, counting from the current hour. */
const HOURLY_ENTRIES = 24;

/**
 * Turn one of Open-Meteo's local ISO strings into an epoch timestamp.
 *
 * This is the single most error-prone part of the integration. With `timezone=auto` the API returns
 * times in the *city's* local zone but without an offset suffix, so `new Date("2026-09-09T21:15")`
 * would interpret them in the *browser's* zone instead - correct only for a viewer sitting in that
 * city, and silently hours out for everyone else. Parsing as UTC and then subtracting the reported
 * offset gives the real instant regardless of where the viewer is.
 */
function toEpochMs(localIso: string, utcOffsetSeconds: number): number {
  return Date.parse(`${localIso}Z`) - utcOffsetSeconds * 1000;
}

/**
 * Map a WMO weather code onto the Domain condition.
 * Code reference: https://open-meteo.com/en/docs (WMO 4677 subset)
 */
function toCondition(code: number, isDaytime: boolean): WeatherCondition {
  if (code === 0 || code === 1) return isDaytime ? 'clear-day' : 'clear-night';
  if (code === 2) return 'partly-cloudy';
  if (code === 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 95) return 'thunderstorm';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  // Heavy rain, freezing rain and violent showers all warrant the stronger visual treatment
  if (code === 65 || code === 66 || code === 67 || code === 82) return 'heavy-rain';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'light-rain';
  return 'unknown';
}

/**
 * Readable text for a WMO code.
 * Unlike the other two providers, Open-Meteo returns only a numeric code, so the wording is ours.
 * It is kept close to the standard WMO descriptions so it reads like weather rather than jargon.
 */
function toConditionText(code: number): string {
  const texts: Record<number, string> = {
    0: 'Clear sky',
    1: 'Mainly clear',
    2: 'Partly cloudy',
    3: 'Overcast',
    45: 'Fog',
    48: 'Depositing rime fog',
    51: 'Light drizzle',
    53: 'Drizzle',
    55: 'Dense drizzle',
    56: 'Light freezing drizzle',
    57: 'Freezing drizzle',
    61: 'Slight rain',
    63: 'Moderate rain',
    65: 'Heavy rain',
    66: 'Light freezing rain',
    67: 'Freezing rain',
    71: 'Slight snowfall',
    73: 'Snowfall',
    75: 'Heavy snowfall',
    77: 'Snow grains',
    80: 'Slight rain showers',
    81: 'Rain showers',
    82: 'Violent rain showers',
    85: 'Slight snow showers',
    86: 'Snow showers',
    95: 'Thunderstorm',
    96: 'Thunderstorm with hail',
    99: 'Thunderstorm with heavy hail',
  };
  return texts[code] ?? 'Unknown conditions';
}

/** Open-Meteo uses null for "no value"; the Domain uses undefined. */
function orUndefined(value: number | null | undefined): number | undefined {
  return value === null || value === undefined ? undefined : value;
}

function buildCurrent(data: OpenMeteoResponse, now: number): CurrentWeather {
  const current = data.current;
  const daily = data.daily;
  // is_day is 1 or 0. Without it, fall back to daytime so the icon set stays sensible.
  const isDaytime = current?.is_day === undefined ? true : current.is_day === 1;
  const code = current?.weather_code ?? -1;

  // The current block carries no UV, but today's daily maximum is the closest honest stand-in and is
  // what the outfit rules need. Taking the hourly value for this exact hour would be more precise;
  // the daily max is used because the rules are about "is today a high-UV day".
  const uvIndex = orUndefined(daily?.uv_index_max?.[0]);

  return {
    observedAt: current ? toEpochMs(current.time, data.utc_offset_seconds) : now,
    temperatureC: current?.temperature_2m ?? 0,
    feelsLikeC: orUndefined(current?.apparent_temperature),
    condition: toCondition(code, isDaytime),
    conditionText: toConditionText(code),
    // The current block has no precipitation probability, only observed precipitation, so today's
    // daily maximum is used rather than inventing a number from millimetres already fallen.
    precipitationProbability: orUndefined(daily?.precipitation_probability_max?.[0]),
    humidity: orUndefined(current?.relative_humidity_2m),
    // Requested with wind_speed_unit=ms, so no conversion is needed here.
    windSpeedMs: orUndefined(current?.wind_speed_10m),
    uvIndex,
    isDaytime,
    sunrise: daily?.sunrise?.[0] ? toEpochMs(daily.sunrise[0], data.utc_offset_seconds) : undefined,
    sunset: daily?.sunset?.[0] ? toEpochMs(daily.sunset[0], data.utc_offset_seconds) : undefined,
    pressureHpa: orUndefined(current?.surface_pressure),
  };
}

/**
 * Take the next HOURLY_ENTRIES hours starting from now.
 * The API returns whole days from midnight local time, so the earlier part of today has already
 * passed and would be misleading to show.
 */
function buildHourly(data: OpenMeteoResponse, now: number): HourlyForecast[] {
  const hourly = data.hourly;
  if (!hourly) return [];

  const entries: HourlyForecast[] = hourly.time.map((localIso, index) => ({
    time: toEpochMs(localIso, data.utc_offset_seconds),
    temperatureC: hourly.temperature_2m[index],
    condition: toCondition(hourly.weather_code[index], (hourly.is_day?.[index] ?? 1) === 1),
    precipitationProbability: orUndefined(hourly.precipitation_probability?.[index]),
  }));

  // Keep the slot containing the current hour, so "Now" has something to label
  const startIndex = Math.max(
    0,
    entries.findIndex((entry) => entry.time + 60 * 60 * 1000 > now),
  );
  return entries.slice(startIndex, startIndex + HOURLY_ENTRIES);
}

function buildDaily(data: OpenMeteoResponse): DailyForecast[] {
  const daily = data.daily;
  if (!daily) return [];

  return daily.time.map((date, index) => ({
    date,
    maxTemperatureC: daily.temperature_2m_max[index],
    minTemperatureC: daily.temperature_2m_min[index],
    // Daily entries have no day/night distinction, so they always use the daytime icon
    condition: toCondition(daily.weather_code[index], true),
    conditionText: toConditionText(daily.weather_code[index]),
    precipitationProbability: orUndefined(daily.precipitation_probability_max?.[index]),
    // Requested explicitly so a daily entry carries the same fields the other adapters produce.
    // Matching key sets is what makes the adapters genuinely interchangeable rather than merely
    // type-compatible (LSP, RULES.md 1.3) - the test in tests/data/OpenMeteoAdapter.test.ts asserts it.
    humidity: orUndefined(daily.relative_humidity_2m_mean?.[index]),
    windSpeedMs: orUndefined(daily.wind_speed_10m_max?.[index]),
    uvIndex: orUndefined(daily.uv_index_max?.[index]),
  }));
}

/**
 * Create an OpenMeteoAdapter. Like the other adapters it is a factory function rather than a class,
 * takes no API key, and reaches upstream only through our own proxy.
 * `now` is injectable so tests get deterministic slicing of the hourly window.
 */
export function createOpenMeteoAdapter(now: () => number = Date.now): WeatherApiClient {
  return {
    async getCurrentAndForecast(city: City, days: number): Promise<WeatherForecast> {
      // One upstream request answers everything: Open-Meteo returns current, hourly and daily blocks
      // together, so unlike OpenWeatherMap there is no second round trip.
      const data = await fetchViaWeatherProxy<OpenMeteoResponse>({
        op: 'forecast',
        provider: 'openmeteo',
        latitude: city.latitude,
        longitude: city.longitude,
        days,
      });

      const fetchedAt = now();
      return {
        cityId: city.id,
        utcOffsetSeconds: data.utc_offset_seconds,
        current: buildCurrent(data, fetchedAt),
        daily: buildDaily(data),
        hourly: buildHourly(data, fetchedAt),
        fetchedAt,
        isStale: false,
      };
    },
  };
}
