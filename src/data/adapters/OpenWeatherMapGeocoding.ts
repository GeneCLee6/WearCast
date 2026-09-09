import { createCity, type City } from '../../domain/entities/City';
import { fetchViaWeatherProxy } from './weatherProxyClient';

/**
 * City name search, used when adding a city (see PRD.md 3.1, "search by city name to get
 * coordinates"). This reuses OpenWeatherMap's Geocoding API so the user does not have to sign up for
 * a second service - the same API key covers both (KISS).
 *
 * This is deliberately not part of the WeatherApiClient interface (ISP: weather lookup and geocoding
 * are different concerns), so an adapter that only fetches weather is not forced to implement city
 * search as well.
 *
 * Like the weather calls, these go through our own /api/weather?op=geocode proxy so the API key
 * stays server-side.
 */

interface OwmGeocodingResult {
  name: string;
  local_names?: Record<string, string>;
  lat: number;
  lon: number;
  /** ISO 3166-1 alpha-2 code, e.g. "AU" - not a display name */
  country: string;
  state?: string;
}

/**
 * Turn an ISO 3166-1 alpha-2 country code into a display name ("AU" -> "Australia").
 *
 * The geocoding API returns codes, but the built-in default cities were written with full names.
 * Without this, a searched city showed "AU" while a default city showed "Australia" in the same
 * list - the same data presented two different ways.
 *
 * Intl.DisplayNames is part of the browser (and Node) runtime, so this needs no country lookup table
 * to maintain. It throws on a malformed code and returns undefined for an unknown one, so both cases
 * fall back to showing the raw code rather than an empty string.
 */
function resolveCountryName(code: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Convert one geocoding result into a Domain City (DRY: forward and reverse lookup share this) */
function toCity(result: OwmGeocodingResult, sortOrder: number): City {
  return createCity({
    nameEn: result.name,
    countryEn: resolveCountryName(result.country),
    latitude: result.lat,
    longitude: result.lon,
    sortOrder,
  });
}

/**
 * Reverse geocoding, from coordinates to a city (used by "use my current location", see PRD.md 3.1).
 * Returns null when nothing matches, so the caller can show a message rather than saving a city with
 * no name.
 */
export async function reverseGeocode(latitude: number, longitude: number): Promise<City | null> {
  const results = await fetchViaWeatherProxy<OwmGeocodingResult[]>({
    op: 'reverse',
    provider: 'openweathermap',
    latitude,
    longitude,
    limit: 1,
  });

  const first = results[0];
  if (!first) return null;
  // Build the city from the device's actual coordinates rather than the administrative centre point,
  // so the forecast matches where the user really is.
  return toCity({ ...first, lat: latitude, lon: longitude }, 0);
}

export async function searchCities(query: string, limit = 5): Promise<City[]> {
  if (!query.trim()) return [];

  const results = await fetchViaWeatherProxy<OwmGeocodingResult[]>({
    op: 'geocode',
    provider: 'openweathermap',
    query,
    limit,
  });

  return results.map(toCity);
}
