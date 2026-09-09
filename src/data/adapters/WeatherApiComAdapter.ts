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
 * WeatherApiComAdapter: the second WeatherApiClient implementation, backed by WeatherAPI.com.
 *
 * The existence of this file is the proof of the OCP and LSP claims in ARCHITECTURE.md and RULES.md:
 * - OCP (RULES.md 1.2): adding a provider meant adding this file. The Domain use cases
 *   (GetForecastForCity, GenerateOutfitSuggestion), the Application store flow and every
 *   Presentation component were left untouched.
 * - LSP (RULES.md 1.3): it returns exactly the same WeatherForecast shape as OpenWeatherMapAdapter
 *   and is directly interchangeable. Nothing above needs an `if (provider === 'weatherapi')` branch.
 * - Fields the vendor genuinely does not provide return undefined rather than invented values.
 *
 * Differences from OpenWeatherMap, all absorbed in this layer and invisible above it:
 * - Units: wind arrives in km/h and is converted to the m/s the Domain uses throughout.
 * - Condition codes: WeatherAPI.com has its own set, so it needs its own mapping table.
 * - Endpoints: forecast.json returns current conditions and the daily forecast together, so one
 *   request suffices where OpenWeatherMap needs two - which also spends less free-tier quota.
 * - The free tier caps the forecast at 3 days, fewer than OpenWeatherMap. A shorter forecast simply
 *   returns fewer daily entries; nothing is fabricated (LSP: missing is missing).
 *
 * As with every weather call, the key is added by the server-side /api/weather proxy
 * (provider=weatherapi). The client holds no key.
 */

interface WeatherApiComCondition {
  text: string;
  code: number;
}

interface WeatherApiComCurrent {
  last_updated_epoch: number;
  /** Local-time string for the same instant, e.g. "2026-09-09 21:15" - see deriveUtcOffsetSeconds */
  last_updated?: string;
  temp_c: number;
  feelslike_c: number;
  is_day: 0 | 1;
  condition: WeatherApiComCondition;
  wind_kph: number;
  humidity: number;
  uv?: number;
  pressure_mb?: number;
}

interface WeatherApiComHour {
  time_epoch: number;
  temp_c: number;
  is_day: 0 | 1;
  condition: WeatherApiComCondition;
  chance_of_rain?: number;
}

interface WeatherApiComForecastDay {
  date: string;
  hour?: WeatherApiComHour[];
  astro?: { sunrise?: string; sunset?: string };
  day: {
    maxtemp_c: number;
    mintemp_c: number;
    avghumidity?: number;
    maxwind_kph?: number;
    daily_chance_of_rain?: number;
    uv?: number;
    condition: WeatherApiComCondition;
  };
}

interface WeatherApiComForecastResponse {
  current: WeatherApiComCurrent;
  forecast: { forecastday: WeatherApiComForecastDay[] };
}

const KPH_TO_MS = 1 / 3.6;

/**
 * Map a WeatherAPI.com condition code onto the Domain WeatherCondition.
 * Code list: https://www.weatherapi.com/docs/weather_conditions.json
 */
export function mapWeatherApiComConditionCode(code: number, isDay: boolean): WeatherCondition {
  if (code === 1000) return isDay ? 'clear-day' : 'clear-night';
  if (code === 1003) return 'partly-cloudy';
  if (code === 1006 || code === 1009) return 'cloudy';
  if (code === 1030 || code === 1135 || code === 1147) return 'fog';
  if (code === 1087 || code === 1273 || code === 1276 || code === 1279 || code === 1282) return 'thunderstorm';
  // Snow and ice pellets
  if (
    code === 1066 ||
    code === 1069 ||
    code === 1114 ||
    code === 1117 ||
    (code >= 1210 && code <= 1225) ||
    (code >= 1237 && code <= 1264)
  ) {
    return 'snow';
  }
  // Heavy rain
  if (code === 1192 || code === 1195 || code === 1201 || code === 1243 || code === 1246) return 'heavy-rain';
  // All other rain, including drizzle and intermittent showers
  if ((code >= 1063 && code <= 1201) || code === 1240) return 'light-rain';
  return 'unknown';
}

/**
 * Work out the city's UTC offset from the pair of fields WeatherAPI.com already returns.
 *
 * Unlike Open-Meteo and OpenWeatherMap, this provider reports no offset directly. It does return the
 * same instant twice though: `last_updated_epoch` as a true epoch, and `last_updated` as a
 * local-time string. The difference between them is the offset.
 *
 * The result is rounded to the nearest 15 minutes because every real timezone is a multiple of 15,
 * which absorbs the seconds-level skew between the two fields. Returns undefined when the string is
 * missing or unparseable, so the UI falls back to the viewer's timezone rather than to a wrong one.
 */
function deriveUtcOffsetSeconds(current: WeatherApiComCurrent): number | undefined {
  if (!current.last_updated) return undefined;
  const asIfUtc = Date.parse(`${current.last_updated.replace(' ', 'T')}:00Z`);
  if (Number.isNaN(asIfUtc)) return undefined;
  const quarterHours = Math.round((asIfUtc / 1000 - current.last_updated_epoch) / 900);
  return quarterHours * 900;
}

function buildCurrentWeather(raw: WeatherApiComCurrent): CurrentWeather {
  const isDaytime = raw.is_day === 1;
  return {
    observedAt: raw.last_updated_epoch * 1000,
    temperatureC: raw.temp_c,
    feelsLikeC: raw.feelslike_c,
    condition: mapWeatherApiComConditionCode(raw.condition.code, isDaytime),
    conditionText: raw.condition.text,
    humidity: raw.humidity,
    windSpeedMs: raw.wind_kph * KPH_TO_MS,
    uvIndex: raw.uv,
    isDaytime,
    // The current endpoint has no present-moment precipitation probability, only daily values, so
    // this is explicitly undefined (LSP)
    precipitationProbability: undefined,
    // astro returns sunrise/sunset as local-time strings like "06:42 AM", not the epoch ms the
    // Domain expects, and the free tier gives no reliable timezone offset to convert with. Returning
    // undefined is honest; guessing would not be (LSP)
    sunrise: undefined,
    sunset: undefined,
    pressureHpa: raw.pressure_mb,
  };
}

/** Take the rest of today plus the start of tomorrow to assemble roughly 24 hours of hourly data */
function buildHourly(days: WeatherApiComForecastDay[], nowMs: number, count = 8): HourlyForecast[] {
  return days
    .flatMap((day) => day.hour ?? [])
    .map((hour) => ({
      time: hour.time_epoch * 1000,
      temperatureC: hour.temp_c,
      condition: mapWeatherApiComConditionCode(hour.condition.code, hour.is_day === 1),
      precipitationProbability: hour.chance_of_rain,
    }))
    .filter((hour) => hour.time >= nowMs)
    .slice(0, count);
}

function buildDailyForecast(raw: WeatherApiComForecastDay): DailyForecast {
  const day = raw.day;
  return {
    date: raw.date,
    maxTemperatureC: day.maxtemp_c,
    minTemperatureC: day.mintemp_c,
    // Daily entries have no day/night distinction, so they always use the daytime icon
    condition: mapWeatherApiComConditionCode(day.condition.code, true),
    conditionText: day.condition.text,
    precipitationProbability: day.daily_chance_of_rain,
    humidity: day.avghumidity,
    windSpeedMs: day.maxwind_kph === undefined ? undefined : day.maxwind_kph * KPH_TO_MS,
    uvIndex: day.uv,
  };
}

/**
 * Create a WeatherApiComAdapter. Like createOpenWeatherMapAdapter it takes no API key - the key
 * lives on the server - and it implements the interface as a factory function (KISS, RULES.md 3).
 */
export function createWeatherApiComAdapter(): WeatherApiClient {
  return {
    async getCurrentAndForecast(city: City, days: number): Promise<WeatherForecast> {
      const raw = await fetchViaWeatherProxy<WeatherApiComForecastResponse>({
        op: 'forecast',
        provider: 'weatherapi',
        latitude: city.latitude,
        longitude: city.longitude,
        days,
      });

      const nowMs = Date.now();
      return {
        cityId: city.id,
        utcOffsetSeconds: deriveUtcOffsetSeconds(raw.current),
        current: buildCurrentWeather(raw.current),
        daily: raw.forecast.forecastday.slice(0, days).map(buildDailyForecast),
        hourly: buildHourly(raw.forecast.forecastday, nowMs),
        fetchedAt: nowMs,
        isStale: false,
      };
    },
  };
}
