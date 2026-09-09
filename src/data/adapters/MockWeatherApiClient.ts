import type { City } from '../../domain/entities/City';
import type { HourlyForecast, WeatherCondition, WeatherForecast } from '../../domain/entities/WeatherForecast';
import type { WeatherApiClient } from '../../domain/interfaces/WeatherApiClient';

/**
 * MockWeatherApiClient：以固定假資料實作 WeatherApiClient 的開發/測試專用 Adapter。
 * MockWeatherApiClient: a fixture-backed WeatherApiClient used only for local dev + tests.
 *
 * 用途（僅此兩者，正式環境絕不會走到這條路徑）：
 * 1. 本機還沒有 API Key 時，用 `VITE_USE_MOCK_WEATHER=true npm run dev` 肉眼驗證「有資料」的畫面。
 * 2. 元件測試中注入假資料，不需要打真實網路（見 tests/presentation/）。
 *
 * 這同時是 LSP 的實際驗證（見 RULES.md 1.3）：Mock 與 OpenWeatherMapAdapter 回傳完全相同形狀的
 * WeatherForecast，上層（GetForecastForCity / store / UI）不需要任何「這是不是 mock」的判斷。
 */

const CONDITION_CYCLE: WeatherCondition[] = ['clear-day', 'partly-cloudy', 'cloudy', 'light-rain', 'heavy-rain'];
const CONDITION_TEXT = ['Clear', 'Partly cloudy', 'Overcast', 'Light showers', 'Heavy rain'];

/** 依城市 id 產生穩定但有變化的假資料，讓不同城市的卡片顏色/建議不會長得一模一樣 */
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

/** 模擬「每 3 小時一筆、共 8 筆」，與 OpenWeatherMap 免費方案的實際粒度一致 */
function buildHourly(nowMs: number, baseTempC: number, seed: number): HourlyForecast[] {
  const start = new Date(nowMs);
  start.setMinutes(0, 0, 0);

  return Array.from({ length: 8 }, (_, index) => {
    const time = start.getTime() + index * 3 * 60 * 60 * 1000;
    const hourOfDay = new Date(time).getHours();
    // 讓溫度隨時間呈現日夜起伏，看起來像真的預報曲線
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
 * 建立 Mock Adapter。`now` 可注入以便測試取得可預期的日期。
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
