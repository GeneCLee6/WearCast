import type { City } from '../entities/City';
import type { WeatherForecast } from '../entities/WeatherForecast';

/**
 * WeatherApiClient：天氣查詢的抽象介面（ISP：只管天氣查詢，不管定位、不管快取、不管持久化）。
 * 由 Data 層的具體 Adapter 實作（例如 OpenWeatherMapAdapter）。
 * Domain / Application 層只依賴這個介面，完全不 import 任何供應商 SDK 或原始回應型別（DIP，見 RULES.md 1.5）。
 */
export interface WeatherApiClient {
  /**
   * 取得指定城市的當前天氣與未來 `days` 天預報。
   * 任何供應商特定的錯誤（逾時、額度用盡等）都應以拋出 Error 的方式呈現，
   * 由呼叫端（GetForecastForCity）決定如何降級處理，Adapter 本身不做快取或降級邏輯。
   */
  getCurrentAndForecast(city: City, days: number): Promise<WeatherForecast>;
}
