/**
 * WeatherForecast: the Domain shape for weather data.
 * Every WeatherApiClient implementation must return this shape regardless of vendor (see the LSP
 * section of RULES.md). Where a vendor cannot supply a field, that field is undefined - never
 * substituted with invented data.
 */

/** Condition codes, decoupled from any vendor's own codes. Each adapter maps into these (DIP). */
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
  /** When the observation was made or fetched (epoch ms) */
  observedAt: number;
  temperatureC: number;
  /** Feels-like temperature; undefined when the vendor does not supply it */
  feelsLikeC?: number;
  condition: WeatherCondition;
  /** Human-readable condition text, as supplied by the vendor */
  conditionText: string;
  /** Precipitation probability, 0-100; undefined when the vendor does not supply it */
  precipitationProbability?: number;
  /** Relative humidity, 0-100 */
  humidity?: number;
  /** Wind speed in metres per second */
  windSpeedMs?: number;
  /** UV index; undefined when the vendor does not supply it */
  uvIndex?: number;
  /** Whether it is night, which selects clear-day versus clear-night icons and gradients */
  isDaytime: boolean;
  /** Sunrise (epoch ms); undefined when the vendor does not supply it */
  sunrise?: number;
  /** Sunset (epoch ms); undefined when the vendor does not supply it */
  sunset?: number;
  /** Pressure in hPa; undefined when the vendor does not supply it */
  pressureHpa?: number;
}

/**
 * One point in an hourly forecast.
 * OpenWeatherMap's free forecast endpoint is natively one entry every 3 hours, and WeatherAPI.com's
 * free tier also returns hourly data, so this is real vendor data rather than an invented field.
 */
export interface HourlyForecast {
  /** The time this entry describes (epoch ms) */
  time: number;
  temperatureC: number;
  condition: WeatherCondition;
  precipitationProbability?: number;
}

export interface DailyForecast {
  /** The date (ISO 8601, e.g. "2026-09-02") in the city local timezone */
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
  /**
   * Seconds to add to UTC to get the city's local time.
   *
   * Without this, clock times are rendered in the *viewer's* timezone, so a user in Taipei sees
   * Melbourne's 06:30 sunrise displayed as 04:30. For an app whose entire purpose is watching two
   * cities in different timezones at once, that is a correctness bug rather than a nicety.
   *
   * Undefined when the provider does not report an offset, in which case the UI falls back to the
   * viewer's timezone - the same "missing is missing" rule the rest of this type follows.
   */
  utcOffsetSeconds?: number;
  current: CurrentWeather;
  /** Multi-day forecast including today, sorted by date ascending */
  daily: DailyForecast[];
  /**
   * Every hourly entry from the current hour onwards that the provider supplied, sorted ascending.
   *
   * This is deliberately not trimmed to the next 24 hours. The day drill-down needs the hours that
   * belong to a chosen day, which may be several days out, and the data has already been fetched -
   * re-requesting per day would spend quota to re-download bytes we already hold.
   *
   * How far it reaches is a property of the provider: Open-Meteo returns a week or more of true
   * hourly data, OpenWeatherMap's free tier only three-hourly slots, WeatherAPI.com three days.
   * A vendor without hourly data returns an empty array rather than omitting the field or inventing
   * entries, so every adapter's return shape stays identical (LSP, see RULES.md 1.3).
   */
  hourly: HourlyForecast[];
  /** When this was fetched, used for cache expiry */
  fetchedAt: number;
  /**
   * True when this is degraded data: on API failure the last cached result is returned with this
   * flag set, and the Presentation layer shows a may-be-out-of-date notice (ARCHITECTURE.md 6).
   */
  isStale: boolean;
}
