import type { WeatherForecast } from '../entities/WeatherForecast';

/**
 * WeatherCache：天氣資料快取介面（ISP：只管「資料存不存在、有沒有過期」，不知道資料從哪個 API 來）。
 * 由 Data 層的 LocalStorageWeatherCache 實作。
 */
export interface WeatherCache {
  /** 取得快取資料；不存在則回傳 null。不判斷是否過期，由呼叫端決定如何使用 expiresAt。 */
  get(cityId: string): CachedWeather | null;
  set(cityId: string, data: WeatherForecast, expiresAt: number): void;
}

export interface CachedWeather {
  data: WeatherForecast;
  expiresAt: number;
}
