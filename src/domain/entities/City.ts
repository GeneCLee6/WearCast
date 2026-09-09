/**
 * City: the canonical representation of a place.
 * Every layer (list, search, detail page) uses this type. No layer may define its own near-identical
 * city shape (DRY, see RULES.md section 2).
 */
export interface City {
  /** Stable unique identifier, derived from the coordinates. See createCity for the precision rule. */
  id: string;
  /** Display name, e.g. "Hsinchu" */
  nameEn: string;
  /** Country or region display name, e.g. "Taiwan" */
  countryEn: string;
  latitude: number;
  longitude: number;
  /** User-defined ordering; lower sorts first */
  sortOrder: number;
}

/**
 * How many decimal places of latitude/longitude go into the id.
 *
 * Two decimals is roughly 1.1 km. That is deliberately coarse: the same city reached by different
 * routes does not arrive with identical coordinates. The built-in default for Hsinchu is
 * 24.8138,120.9675, while the OpenWeatherMap geocoding API answers 24.8066,120.9687 for the same
 * search - about 800 m apart. At four decimals those produce different ids, so searching for a city
 * already in the list added a duplicate card instead of being recognised as already present.
 *
 * Rounding only affects the id. The full-precision latitude and longitude are stored separately and
 * are what actually gets sent to the weather API, so accuracy is unaffected.
 */
const ID_COORDINATE_PRECISION = 2;

/** Factory for City, so id generation lives in exactly one place (DRY / KISS) */
export function createCity(params: Omit<City, 'id'>): City {
  const lat = params.latitude.toFixed(ID_COORDINATE_PRECISION);
  const lon = params.longitude.toFixed(ID_COORDINATE_PRECISION);
  return { id: `${lat},${lon}`, ...params };
}
