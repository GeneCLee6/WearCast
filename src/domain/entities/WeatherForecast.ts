/**
 * WeatherForecast：天氣資料的 Domain 型別。
 * 所有 WeatherApiClient 的實作（不論供應商）都必須回傳這個形狀（見 RULES.md LSP 段落）。
 * 若某供應商無法提供某欄位，該欄位需為 undefined，不可用假資料頂替。
 */

/** 天氣狀況代碼，與供應商原始代碼脫鉤，由各 Adapter 自行映射（DIP） */
export type WeatherCondition =
  | 'clear-day'
  | 'clear-night'
  | 'partly-cloudy'
  | 'cloudy'
  | 'light-rain'
  | 'heavy-rain'
  | 'thunderstorm'
  | 'snow'
  | 'fog'
  | 'windy'
  | 'unknown';

export interface CurrentWeather {
  /** 觀測/取得資料的時間戳（epoch ms） */
  observedAt: number;
  temperatureC: number;
  /** 體感溫度，供應商若無此資料則為 undefined */
  feelsLikeC?: number;
  condition: WeatherCondition;
  /** 天氣狀況文字描述（供應商原文或映射後的中文描述） */
  conditionText: string;
  /** 降雨機率 0-100，供應商若無此資料則為 undefined */
  precipitationProbability?: number;
  /** 相對濕度 0-100 */
  humidity?: number;
  /** 風速，公尺/秒 */
  windSpeedMs?: number;
  /** 紫外線指數，供應商若無則為 undefined */
  uvIndex?: number;
  /** 是否為夜間（供決定 clear-day / clear-night 等圖示與配色使用） */
  isDaytime: boolean;
}

export interface DailyForecast {
  /** 該日日期（ISO 8601 date, 例如 "2026-09-02"），以該城市當地時區為準 */
  date: string;
  maxTemperatureC: number;
  minTemperatureC: number;
  condition: WeatherCondition;
  conditionText: string;
  precipitationProbability?: number;
  humidity?: number;
  windSpeedMs?: number;
  uvIndex?: number;
}

export interface WeatherForecast {
  cityId: string;
  current: CurrentWeather;
  /** 未來多日預報（含今日），依日期升冪排序 */
  daily: DailyForecast[];
  /** 資料取得時間戳，用於快取有效期判斷 */
  fetchedAt: number;
  /**
   * 是否為「非最新」的降級資料：API 失敗時回傳最後一次快取的結果會標記為 true，
   * 由 Presentation 層顯示「資料可能非最新」提示（見 ARCHITECTURE.md 第 6 節）。
   */
  isStale: boolean;
}
