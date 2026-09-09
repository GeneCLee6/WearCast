import type { WeatherCondition } from '../domain/entities/WeatherForecast';
import type { OutfitIconKey } from '../domain/entities/OutfitSuggestion';

// Meteocons (@bybas/weather-icons, MIT). Imported as SVG files, which Vite turns into URLs and
// vite-plugin-pwa precaches, so they still render offline.
import clearDay from '@bybas/weather-icons/production/fill/all/clear-day.svg';
import clearNight from '@bybas/weather-icons/production/fill/all/clear-night.svg';
import partlyCloudyDay from '@bybas/weather-icons/production/fill/all/partly-cloudy-day.svg';
import cloudyIcon from '@bybas/weather-icons/production/fill/all/cloudy.svg';
import drizzleIcon from '@bybas/weather-icons/production/fill/all/drizzle.svg';
import rainIcon from '@bybas/weather-icons/production/fill/all/rain.svg';
import thunderstormsIcon from '@bybas/weather-icons/production/fill/all/thunderstorms.svg';
import snowIcon from '@bybas/weather-icons/production/fill/all/snow.svg';
import fogIcon from '@bybas/weather-icons/production/fill/all/fog.svg';
import windIcon from '@bybas/weather-icons/production/fill/all/wind.svg';
import notAvailableIcon from '@bybas/weather-icons/production/fill/all/not-available.svg';

/**
 * Lookup tables from weather condition and outfit advice to icons and gradient classes.
 * Purely presentational mapping, so it belongs in Presentation and not Domain (RULES.md, SRP).
 *
 * Why Meteocons instead of emoji:
 * emoji glyphs are chosen by the user's operating system, so the same sun character looks entirely
 * different on Windows, macOS and Android - and distinctly crude on some of them. That makes it a
 * cross-platform correctness problem, not only an aesthetic one.
 * Meteocons are MIT-licensed SVGs shipped with the project, so every device sees the same thing.
 */

/** Condition to Meteocons icon URL. The single mapping point in the project; the Domain
    WeatherCondition type is unaffected by it. */
export const CONDITION_ICON: Record<WeatherCondition, string> = {
  'clear-day': clearDay,
  'clear-night': clearNight,
  'partly-cloudy': partlyCloudyDay,
  cloudy: cloudyIcon,
  'light-rain': drizzleIcon,
  'heavy-rain': rainIcon,
  thunderstorm: thunderstormsIcon,
  snow: snowIcon,
  fog: fogIcon,
  windy: windIcon,
  unknown: notAvailableIcon,
};

/** Readable descriptions used as the icons' alternative text (accessibility) */
export const CONDITION_LABEL: Record<WeatherCondition, string> = {
  'clear-day': 'Clear',
  'clear-night': 'Clear night',
  'partly-cloudy': 'Partly cloudy',
  cloudy: 'Cloudy',
  'light-rain': 'Light rain',
  'heavy-rain': 'Heavy rain',
  thunderstorm: 'Thunderstorm',
  snow: 'Snow',
  fog: 'Fog',
  windy: 'Windy',
  unknown: 'Unknown conditions',
};

/**
 * Outfit advice icons, named after lucide-react components (the outline style DESIGN.md 4 calls
 * for). Only the names live here; OutfitSuggestionCard resolves them to components, which keeps this
 * pure-data module free of any React import.
 */
export type OutfitLucideIcon =
  | 'shirt'
  | 'umbrella'
  | 'wind'
  | 'sun'
  | 'droplets'
  | 'glasses'
  | 'layers'
  | 'thermometer-snowflake'
  | 'sparkles';

export const OUTFIT_ICON: Record<OutfitIconKey, OutfitLucideIcon> = {
  jacket: 'shirt',
  'heavy-coat': 'thermometer-snowflake',
  windbreaker: 'wind',
  scarf: 'layers',
  't-shirt': 'shirt',
  umbrella: 'umbrella',
  sunglasses: 'glasses',
  sunscreen: 'sun',
  water: 'droplets',
  breathable: 'shirt',
  layers: 'layers',
  default: 'sparkles',
};

/**
 * Pick the background gradient class for a condition (DESIGN.md 1.1).
 * The caller separately applies the "dark mode always uses the night gradient" rule (DESIGN.md 5);
 * this function only answers "which gradient does this condition map to".
 */
export function conditionGradientClass(condition: WeatherCondition): string {
  switch (condition) {
    case 'clear-day':
      return 'gradient-clear-day';
    case 'clear-night':
      return 'gradient-night';
    case 'light-rain':
    case 'heavy-rain':
      return 'gradient-rain';
    // Thunderstorms are separated from ordinary rain: they feel different and call for different
    // preparation, so the cards should not share a colour
    case 'thunderstorm':
      return 'gradient-thunderstorm';
    case 'snow':
      return 'gradient-snow';
    // Partly cloudy is the most common condition of all. Sharing the grey overcast gradient made
    // the app look identical most of the time, so it gets its own hue.
    case 'partly-cloudy':
      return 'gradient-partly-cloudy';
    case 'fog':
      return 'gradient-fog';
    case 'windy':
      return 'gradient-windy';
    case 'cloudy':
    case 'unknown':
    default:
      return 'gradient-cloudy';
  }
}

/**
 * Map a temperature to its scale colour, used by the forecast range bars.
 * The thresholds roughly align with the comfort bands in GenerateOutfitSuggestion, but this is a
 * purely visual mapping.
 */
export function temperatureScaleVar(celsius: number): string {
  if (celsius < 10) return 'var(--temp-cold)';
  if (celsius < 20) return 'var(--temp-mild)';
  if (celsius < 28) return 'var(--temp-warm)';
  return 'var(--temp-hot)';
}
