import { createCity } from '../domain/entities/City';
import type { City } from '../domain/entities/City';

/**
 * The default saved cities (Hsinchu and Melbourne).
 * Defined exactly once here. The ManageFavoriteCities initialisation and any future "reset to
 * defaults" feature both reference this constant (DRY, see RULES.md section 2).
 *
 * Coordinate sources:
 * - Hsinchu, Taiwan: 24.8138 N, 120.9675 E
 * - Melbourne, Australia: -37.8136 S, 144.9631 E
 *
 * These differ slightly from what the geocoding API returns for the same names (about 800 m for
 * Hsinchu), which is why City ids are rounded - see ID_COORDINATE_PRECISION in domain/entities/City.
 */
export const DEFAULT_FAVORITE_CITIES: City[] = [
  createCity({
    nameEn: 'Hsinchu',
    countryEn: 'Taiwan',
    latitude: 24.8138,
    longitude: 120.9675,
    sortOrder: 0,
  }),
  createCity({
    nameEn: 'Melbourne',
    countryEn: 'Australia',
    latitude: -37.8136,
    longitude: 144.9631,
    sortOrder: 1,
  }),
];

/** Weather cache lifetime in ms. ARCHITECTURE.md section 6 suggests 15-30 minutes; this is the midpoint. */
export const WEATHER_CACHE_TTL_MS = 20 * 60 * 1000;

/**
 * The most cities the saved list may hold. One cap for every device: it is the largest number of
 * cards that fit in the wide-screen sidebar at 1280x720 next to the add form and the footer note,
 * so the list never needs to scroll (DESIGN.md 3.1). Enforced by ManageFavoriteCities.add, not just
 * the UI.
 */
export const MAX_SAVED_CITIES = 5;

/** How many days of forecast to request (see PRD.md 3.2) */
export const FORECAST_DAYS = 7;

/** localStorage keys, centralised so no caller hardcodes a string (DRY) */
export const STORAGE_KEYS = {
  favoriteCities: 'wearcast:favoriteCities',
  weatherCachePrefix: 'wearcast:weatherCache:',
  themePreference: 'wearcast:themePreference',
  temperatureUnit: 'wearcast:temperatureUnit',
  locale: 'wearcast:locale',
} as const;
