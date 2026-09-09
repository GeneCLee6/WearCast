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
 * OpenWeatherMapAdapter：WeatherApiClient 的具體實作，串接 OpenWeatherMap 免費方案。
 *
 * 為什麼選 OpenWeatherMap（而非 WeatherAPI.com）：
 * - 免費方案（Current Weather + 5 day/3 hour Forecast）不需要信用卡即可申請，門檻低，符合個人專案定位。
 * - 使用量大、文件成熟、社群範例多，日後若要換成 One Call API 3.0（付費）或改用 WeatherAPI.com
 *   只需在 data/adapters/ 新增新的 Adapter 實作同一介面即可（OCP，見 RULES.md 1.2）。
 *
 * 金鑰處理（重要）：本 Adapter 不接收也不持有 API Key。它只呼叫自家的 /api/weather 反向代理，
 * 由伺服器端補上金鑰（見 api/_weatherProxy.ts 與 weatherProxyClient.ts）。這樣金鑰就不會被
 * 打包進前端 bundle 而公開外洩。對 Domain 層而言介面完全沒變（仍是 WeatherApiClient）。
 *
 * 已知限制（合理取捨，已於 README 說明）：
 * - 免費的「5 day / 3-hour forecast」端點只提供未來 5 天、每 3 小時一筆資料，並非官方 7 天逐日預報。
 *   本 Adapter 會將 3 小時區間資料依日期聚合成「每日」預報（取當日最高/最低溫、正午前後的天氣狀況代表當日圖示），
 *   因此實際可用天數約為 5–6 天，而非 PRD 理想中的 7 天。若日後升級為付費 One Call API 3.0，
 *   只需替換本檔案的 fetch 邏輯，Domain 與上層完全不受影響（LSP）。
 */

interface OwmWeatherEntry {
  id: number;
  main: string;
  description: string;
  icon: string;
}

interface OwmCurrentResponse {
  dt: number;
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

/** 將 OpenWeatherMap 的天氣代碼／icon 映射為 Domain 的 WeatherCondition（與供應商脫鉤，見 WeatherForecast.ts） */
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
    // OpenWeatherMap 免費方案不含降雨機率與紫外線指數於 current weather 端點，明確回傳 undefined（LSP）
    precipitationProbability: undefined,
    uvIndex: undefined,
    sunrise: raw.sys ? raw.sys.sunrise * 1000 : undefined,
    sunset: raw.sys ? raw.sys.sunset * 1000 : undefined,
    pressureHpa: raw.main.pressure,
  };
}

/**
 * 免費方案的 forecast 端點本身就是「每 3 小時一筆」，直接取前幾筆即為逐時預報。
 * 取 8 筆＝涵蓋未來約 24 小時。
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
    // 用最接近中午 12:00 的資料點代表當日天氣狀況圖示與描述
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
 * 建立 OpenWeatherMapAdapter。以工廠函式（而非 class）實作 WeatherApiClient 介面，
 * 依賴注入採建構子參數/工廠函式即可，不需要 DI 容器（KISS，見 RULES.md 3）。
 * 不需要傳入 API Key——金鑰由伺服器端的 /api/weather 代理補上。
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
        current: buildCurrentWeather(currentRaw),
        daily,
        hourly: buildHourly(forecastRaw.list),
        fetchedAt: Date.now(),
        isStale: false,
      };
    },
  };
}
