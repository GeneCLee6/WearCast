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
 * WeatherApiComAdapter：WeatherApiClient 的第二個實作，串接 WeatherAPI.com。
 *
 * 這個檔案的存在本身就是 ARCHITECTURE.md / RULES.md 承諾的 OCP + LSP 驗證：
 * - OCP（RULES.md 1.2）：新增供應商只需要「新增這個檔案」，Domain 用例（GetForecastForCity、
 *   GenerateOutfitSuggestion）、Application store 的流程、以及所有 Presentation 元件都沒有被修改。
 * - LSP（RULES.md 1.3）：它與 OpenWeatherMapAdapter 回傳完全相同形狀的 WeatherForecast，
 *   可以直接互換；上層不需要任何 `if (provider === 'weatherapi')` 的判斷。
 * - 供應商真的沒有的欄位一律回傳 undefined，不用假資料頂替（例如免費方案沒有的資料）。
 *
 * 與 OpenWeatherMap 的差異（都被封裝在這一層，上層看不到）：
 * - 單位：風速原始單位是 km/h，這裡換算成 Domain 統一使用的 m/s。
 * - 天氣代碼：WeatherAPI.com 用自己的 condition code，需另做一套映射。
 * - 端點：forecast.json 一次就同時回傳「當前天氣 + 逐日預報」，因此只需要一次請求
 *   （OpenWeatherMap 需要兩次），可省下免費方案的額度。
 * - 免費方案的預報上限是 3 天，少於 OpenWeatherMap；不足的天數就是回傳較少的 daily 項目，
 *   不會捏造資料（LSP：欄位缺就是缺）。
 *
 * 與天氣查詢一樣，API Key 由伺服器端的 /api/weather 代理補上（provider=weatherapi），
 * 前端不持有任何金鑰。
 */

interface WeatherApiComCondition {
  text: string;
  code: number;
}

interface WeatherApiComCurrent {
  last_updated_epoch: number;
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
 * 將 WeatherAPI.com 的 condition code 映射為 Domain 的 WeatherCondition。
 * 代碼表出自 https://www.weatherapi.com/docs/weather_conditions.json
 */
export function mapWeatherApiComConditionCode(code: number, isDay: boolean): WeatherCondition {
  if (code === 1000) return isDay ? 'clear-day' : 'clear-night';
  if (code === 1003) return 'partly-cloudy';
  if (code === 1006 || code === 1009) return 'cloudy';
  if (code === 1030 || code === 1135 || code === 1147) return 'fog';
  if (code === 1087 || code === 1273 || code === 1276 || code === 1279 || code === 1282) return 'thunderstorm';
  // 降雪與冰珠類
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
  // 大雨/豪雨類
  if (code === 1192 || code === 1195 || code === 1201 || code === 1243 || code === 1246) return 'heavy-rain';
  // 其餘降雨（含毛毛雨、間歇陣雨）
  if ((code >= 1063 && code <= 1201) || code === 1240) return 'light-rain';
  return 'unknown';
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
    // current 端點沒有「當下的降雨機率」，只有逐日的機率，明確回傳 undefined（LSP）
    precipitationProbability: undefined,
    // astro 的日出日落是 "06:42 AM" 這種當地時間字串，與 Domain 要求的 epoch ms 不同型別，
    // 免費方案也沒有可靠的時區位移可換算，因此明確回傳 undefined 而不是硬湊（LSP）
    sunrise: undefined,
    sunset: undefined,
    pressureHpa: raw.pressure_mb,
  };
}

/** 取今天剩下的時段 + 明天開頭，湊出未來約 24 小時的逐時預報 */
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
    // 逐日資料沒有日夜之分，統一以白天圖示表示
    condition: mapWeatherApiComConditionCode(day.condition.code, true),
    conditionText: day.condition.text,
    precipitationProbability: day.daily_chance_of_rain,
    humidity: day.avghumidity,
    windSpeedMs: day.maxwind_kph === undefined ? undefined : day.maxwind_kph * KPH_TO_MS,
    uvIndex: day.uv,
  };
}

/**
 * 建立 WeatherApiComAdapter。與 createOpenWeatherMapAdapter 一樣不接收 API Key
 * （金鑰在伺服器端），也一樣以工廠函式實作介面（KISS，見 RULES.md 3）。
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
        current: buildCurrentWeather(raw.current),
        daily: raw.forecast.forecastday.slice(0, days).map(buildDailyForecast),
        hourly: buildHourly(raw.forecast.forecastday, nowMs),
        fetchedAt: nowMs,
        isStale: false,
      };
    },
  };
}
