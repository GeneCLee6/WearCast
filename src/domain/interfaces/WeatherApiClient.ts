import type { City } from '../entities/City';
import type { WeatherForecast } from '../entities/WeatherForecast';

/**
 * WeatherApiClient: the abstraction for weather lookup (ISP: weather only - no location, no
 * caching, no persistence).
 * Implemented by concrete adapters in the Data layer, such as OpenWeatherMapAdapter.
 * Domain and Application depend on this interface alone and import no vendor SDK or raw response
 * type (DIP, RULES.md 1.5).
 */
export interface WeatherApiClient {
  /**
   * Fetch current conditions plus the next `days` days for a city.
   * Any vendor-specific failure - timeout, exhausted quota - is surfaced by throwing an Error. The
   * caller (GetForecastForCity) decides how to degrade; adapters implement no caching or fallback.
   */
  getCurrentAndForecast(city: City, days: number): Promise<WeatherForecast>;
}
