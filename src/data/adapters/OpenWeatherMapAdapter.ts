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
 * OpenWeatherMapAdapter: a WeatherApiClient implementation backed by the OpenWeatherMap free tier.
 *
 * Why OpenWeatherMap rather than WeatherAPI.com:
 * - The free tier (Current Weather plus the 5 day / 3 hour Forecast) needs no credit card, which
 *   suits a personal project.
 * - It is widely used, well documented, and has plenty of community examples. Moving to the paid
 *   One Call API 3.0, or to WeatherAPI.com, only means adding another adapter under data/adapters/
 *   implementing the same interface (OCP, RULES.md 1.2).
 *
 * Key handling (important): this adapter neither receives nor holds an API key. It calls only our
 * own /api/weather reverse proxy, and the server adds the key (see api/_weatherProxy.ts and
 * weatherProxyClient.ts). The key therefore never enters the client bundle. From the Domain layer's
 * point of view nothing changed - this is still just a WeatherApiClient.
 *
 * Known limitation (a deliberate trade-off, documented in the README):
 * - The free "5 day / 3-hour forecast" endpoint returns five days at three-hour resolution, not an
 *   official seven-day daily forecast. This adapter aggregates those slots by date (taking the
 *   day's high and low, and the condition nearest midday as that day's icon), which yields about
 *   5-6 usable days rather than the seven the PRD would prefer. Upgrading to the paid One Call API
 *   3.0 later would mean replacing the fetch logic in this file only; Domain and everything above
 *   are unaffected (LSP).
 */

interface OwmWeatherEntry {
  id: number;
  main: string;
  description: string;
  icon: string;
}

interface OwmCurrentResponse {
  dt: number;
  /** Shift in seconds from UTC for this location - used to render clock times in the city's zone */
  timezone?: number;
  main: { temp: number; feels_like: number; humidity: number; pressure?: number };
  weather: OwmWeatherEntry[];
  wind?: { speed: number };
  sys?: { sunrise: number; sunset: number };
}

interface OwmForecastListItem {
  dt: number;
  dt_txt: string;
  main: { temp: number; temp_min: number; temp_max: number; humidity: number };
  weather: OwmWeatherEntry[];
  wind?: { speed: number };
  pop?: number;
}

interface OwmForecastResponse {
  list: OwmForecastListItem[];
}

/** Map OpenWeatherMap condition codes and icons onto the Domain WeatherCondition, decoupling the
    rest of the app from the vendor (see WeatherForecast.ts) */
export function mapOwmConditionCode(id: number, icon: string): WeatherCondition {
  const isNight = icon.endsWith('n');
  if (id >= 200 && id < 300) return 'thunderstorm';
  if (id >= 300 && id < 400) return 'light-rain';
  if (id >= 500 && id < 505) return 'light-rain';
  if (id >= 505 && id < 600) return 'heavy-rain';
  if (id >= 600 && id < 700) return 'snow';
  if (id >= 700 && id < 800) return 'fog';
  if (id === 800) return isNight ? 'clear-night' : 'clear-day';
  if (id === 801 || id === 802) return 'partly-cloudy';
  if (id >= 803) return 'cloudy';
  return 'unknown';
}

function buildCurrentWeather(raw: OwmCurrentResponse): CurrentWeather {
  const weather = raw.weather[0];
  const nowSec = raw.dt;
  const isDaytime = raw.sys ? nowSec >= raw.sys.sunrise && nowSec < raw.sys.sunset : true;
  return {
    observedAt: raw.dt * 1000,
    temperatureC: raw.main.temp,
    feelsLikeC: raw.main.feels_like,
    condition: mapOwmConditionCode(weather.id, weather.icon),
    conditionText: weather.description,
    humidity: raw.main.humidity,
    windSpeedMs: raw.wind?.speed,
    isDaytime,
    // The free current-weather endpoint carries neither a precipitation probability nor a UV index,
    // so both are explicitly undefined rather than guessed (LSP)
    precipitationProbability: undefined,
    uvIndex: undefined,
    sunrise: raw.sys ? raw.sys.sunrise * 1000 : undefined,
    sunset: raw.sys ? raw.sys.sunset * 1000 : undefined,
    pressureHpa: raw.main.pressure,
  };
}

/**
 * The free forecast endpoint is natively one entry per three hours, so the first few entries are
 * already an hourly forecast. Eight entries covers roughly the next 24 hours.
 */
function buildHourly(list: OwmForecastListItem[], count = 8): HourlyForecast[] {
  return list.slice(0, count).map((item) => {
    const weather = item.weather[0];
    return {
      time: item.dt * 1000,
      temperatureC: item.main.temp,
      condition: mapOwmConditionCode(weather.id, weather.icon),
      precipitationProbability: item.pop === undefined ? undefined : Math.round(item.pop * 100),
    };
  });
}

function groupForecastByDay(list: OwmForecastListItem[]): DailyForecast[] {
  const byDate = new Map<string, OwmForecastListItem[]>();
  for (const item of list) {
    const date = item.dt_txt.slice(0, 10);
    const bucket = byDate.get(date) ?? [];
    bucket.push(item);
    byDate.set(date, bucket);
  }

  const days: DailyForecast[] = [];
  for (const [date, items] of byDate) {
    const maxTemperatureC = Math.max(...items.map((i) => i.main.temp_max));
    const minTemperatureC = Math.min(...items.map((i) => i.main.temp_min));
    // The slot closest to midday represents the day's condition icon and description
    const representative = items.reduce((closest, current) => {
      const hour = (t: OwmForecastListItem) => Number(t.dt_txt.slice(11, 13));
      return Math.abs(hour(current) - 12) < Math.abs(hour(closest) - 12) ? current : closest;
    }, items[0]);
    const weather = representative.weather[0];
    const pops = items.map((i) => i.pop ?? 0);
    const humidities = items.map((i) => i.main.humidity);

    days.push({
      date,
      maxTemperatureC,
      minTemperatureC,
      condition: mapOwmConditionCode(weather.id, weather.icon),
      conditionText: weather.description,
      precipitationProbability: Math.round(Math.max(...pops) * 100),
      humidity: Math.round(humidities.reduce((a, b) => a + b, 0) / humidities.length),
      windSpeedMs: representative.wind?.speed,
      uvIndex: undefined,
    });
  }

  return days.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Create an OpenWeatherMapAdapter. The interface is implemented as a factory function rather than a
 * class: factory parameters are all the dependency injection this needs, with no DI container
 * (KISS, RULES.md 3). No API key is passed in - the /api/weather proxy adds it server-side.
 */
export function createOpenWeatherMapAdapter(): WeatherApiClient {
  return {
    async getCurrentAndForecast(city: City, days: number): Promise<WeatherForecast> {
      const [currentRaw, forecastRaw] = await Promise.all([
        fetchViaWeatherProxy<OwmCurrentResponse>({
          op: 'current',
          provider: 'openweathermap',
          latitude: city.latitude,
          longitude: city.longitude,
        }),
        fetchViaWeatherProxy<OwmForecastResponse>({
          op: 'forecast',
          provider: 'openweathermap',
          latitude: city.latitude,
          longitude: city.longitude,
          days,
        }),
      ]);

      const daily = groupForecastByDay(forecastRaw.list).slice(0, days);

      return {
        cityId: city.id,
        utcOffsetSeconds: currentRaw.timezone,
        current: buildCurrentWeather(currentRaw),
        daily,
        hourly: buildHourly(forecastRaw.list),
        fetchedAt: Date.now(),
        isStale: false,
      };
    },
  };
}
