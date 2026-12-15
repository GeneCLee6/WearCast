// Explicit .ts extensions: this module is imported by the server functions as well as the browser
// app, and Vite's native config loader requires them on that path (same reason api/ uses them).
import type { OutfitAdviceItem, OutfitSuggestion } from '../entities/OutfitSuggestion.ts';
import type { WeatherForecast } from '../entities/WeatherForecast.ts';

/**
 * GenerateOutfitSuggestion: a pure function from WeatherForecast to OutfitSuggestion.
 * No I/O of any kind - no network, no storage, no UI. This is the product's core value
 * (see PRD.md 3.3 and the core selling points in CLAUDE.md).
 *
 * Design: a strategy list. Each rule is an independent function taking the weather context and
 * returning either advice or null. Adding a rule means adding one entry to the array, never editing
 * an existing rule's predicate (OCP, see RULES.md 1.2).
 *
 * Copy is written in English directly, matching the default UI language. Every item carries a stable
 * `reasonCode` (plus a `value` where the copy quotes a number), and Presentation maps those to the
 * other UI languages in src/presentation/strings.ts without touching a single predicate here.
 */

// ---- Thresholds, centralised here rather than hardcoded inside each rule (DRY, RULES.md 2) ----
const VERY_COLD_TEMP_C = 10;
const MILD_LOW_C = 15;
const MILD_HIGH_C = 20;
const COMFY_LOW_C = 20;
const COMFY_HIGH_C = 26;
const HOT_TEMP_C = 30;
const HIGH_RAIN_PROBABILITY = 60;
const LIGHT_RAIN_PROBABILITY = 30;
const HIGH_WIND_MS = 8; // Roughly Beaufort 5 (fresh breeze), where wind resistance becomes obvious
const HIGH_HUMIDITY = 70;
const HIGH_UV_INDEX = 7;
const DAY_NIGHT_DIFF_C = 8;
// ---- Thresholds for the v1.1 rules (PRD.md 7: humidity, day-night swing, UV) ----
const EXTREME_UV_INDEX = 10; // WHO rates 11+ as extreme; from 10 it is worth avoiding midday sun
const MODERATE_UV_INDEX = 3; // WHO rates 3-5 as moderate, where basic sun protection starts
const LOW_HUMIDITY = 30; // Below this the air is dry enough to chap skin and lips
const VERY_HIGH_HUMIDITY = 85; // Near saturation: clothes do not dry and the air feels muggy or clammy
const DAMP_COLD_TEMP_C = 15; // Upper bound for the damp-cold sensation
const BIG_DAY_NIGHT_DIFF_C = 12; // A more extreme swing than DAY_NIGHT_DIFF_C
const WARM_DAY_MAX_C = 28; // Warm during the day
const COOL_NIGHT_MIN_C = 18; // But noticeably cooler after dark

/** The normalised context the rules operate on: WeatherForecast flattened into an easy shape */
export interface OutfitRuleContext {
  temperatureC: number;
  maxTemperatureC?: number;
  minTemperatureC?: number;
  precipitationProbability?: number;
  windSpeedMs?: number;
  humidity?: number;
  uvIndex?: number;
  isClear: boolean;
}

export type OutfitRule = (ctx: OutfitRuleContext) => OutfitAdviceItem | null;

export function buildOutfitRuleContext(forecast: WeatherForecast): OutfitRuleContext {
  const today = forecast.daily[0];
  return {
    temperatureC: forecast.current.temperatureC,
    maxTemperatureC: today?.maxTemperatureC,
    minTemperatureC: today?.minTemperatureC,
    precipitationProbability: today?.precipitationProbability ?? forecast.current.precipitationProbability,
    windSpeedMs: forecast.current.windSpeedMs,
    humidity: forecast.current.humidity,
    uvIndex: forecast.current.uvIndex,
    isClear: forecast.current.condition === 'clear-day' || forecast.current.condition === 'clear-night',
  };
}

// ---- The rules. Each is independent and never modifies another (OCP) ----

const veryColdHeavyCoatRule: OutfitRule = (ctx) => {
  if (ctx.temperatureC >= VERY_COLD_TEMP_C) return null;
  return {
    icon: 'heavy-coat',
    text: 'Below 10°C — wear a heavy coat to stay warm',
    reasonCode: 'very-cold',
  };
};

const coldWindyScarfRule: OutfitRule = (ctx) => {
  if (ctx.temperatureC >= VERY_COLD_TEMP_C) return null;
  if (ctx.windSpeedMs === undefined || ctx.windSpeedMs < HIGH_WIND_MS) return null;
  return {
    icon: 'scarf',
    text: 'Cold and windy — add a scarf and pick a windproof jacket',
    reasonCode: 'cold-and-windy',
  };
};

const mildRainyJacketRule: OutfitRule = (ctx) => {
  const inMildRange = ctx.temperatureC >= MILD_LOW_C && ctx.temperatureC <= MILD_HIGH_C;
  if (!inMildRange) return null;
  if (ctx.precipitationProbability === undefined || ctx.precipitationProbability <= HIGH_RAIN_PROBABILITY) {
    return null;
  }
  return {
    icon: 'jacket',
    text: 'Cool with a high chance of rain — a light jacket will do',
    reasonCode: 'mild-and-rainy',
  };
};

const umbrellaRule: OutfitRule = (ctx) => {
  if (ctx.precipitationProbability === undefined || ctx.precipitationProbability <= HIGH_RAIN_PROBABILITY) {
    return null;
  }
  return {
    icon: 'umbrella',
    text: `${ctx.precipitationProbability}% chance of rain — take an umbrella`,
    reasonCode: 'high-rain-probability',
    value: ctx.precipitationProbability,
  };
};

const hotTshirtRule: OutfitRule = (ctx) => {
  if (ctx.temperatureC <= HOT_TEMP_C) return null;
  return {
    icon: 't-shirt',
    text: 'Hot out — short sleeves and breathable fabrics',
    reasonCode: 'hot',
  };
};

const highUvSunscreenRule: OutfitRule = (ctx) => {
  if (ctx.uvIndex === undefined || ctx.uvIndex < HIGH_UV_INDEX) return null;
  return {
    icon: 'sunscreen',
    text: 'High UV — wear sunscreen and sunglasses',
    reasonCode: 'high-uv',
  };
};

const hotHydrationRule: OutfitRule = (ctx) => {
  if (ctx.temperatureC <= HOT_TEMP_C) return null;
  return {
    icon: 'water',
    text: 'Hot day — keep drinking water',
    reasonCode: 'hot-hydration',
  };
};

/**
 * Cool but not cold (10 <= t < 20).
 *
 * Found the same way as warmDayRule: by running the app against live data. Melbourne at 12 C, dry,
 * with low UV produced no temperature advice at all, because veryCold covers below 10, mildRainy
 * needs rain above 60%, and comfortable starts at 20. That leaves the single most common band in
 * both default cities uncovered.
 *
 * Added rather than folded into an existing predicate, per OCP (RULES.md 1.2).
 */
const coolDayRule: OutfitRule = (ctx) => {
  if (ctx.temperatureC < VERY_COLD_TEMP_C || ctx.temperatureC >= COMFY_LOW_C) return null;
  return {
    icon: 'jacket',
    text: 'Cool out - long sleeves, and a light jacket if you will be outside a while',
    reasonCode: 'cool',
  };
};

/**
 * Warm, but not yet hot (26 < t <= 30).
 *
 * Why this rule exists: comfortableDefaultRule covers 20-26 and hotTshirtRule covers above 30, so
 * nothing fired in between. Testing against the real API, Hsinchu returned exactly 30.0 C at 60%
 * humidity and the whole advice card fell back to "nothing unusual today" - for weather that clearly
 * warrants advice. That is a coverage gap rather than a faulty predicate, so per OCP it is filled by
 * adding a rule rather than widening an existing one (RULES.md 1.2).
 */
const warmDayRule: OutfitRule = (ctx) => {
  if (ctx.temperatureC <= COMFY_HIGH_C || ctx.temperatureC > HOT_TEMP_C) return null;
  return {
    icon: 't-shirt',
    text: 'Warm out — light layers you can take off',
    reasonCode: 'warm',
  };
};

const comfortableDefaultRule: OutfitRule = (ctx) => {
  const inComfyRange = ctx.temperatureC >= COMFY_LOW_C && ctx.temperatureC <= COMFY_HIGH_C;
  if (!inComfyRange) return null;
  const lowRainOrUnknown = ctx.precipitationProbability === undefined || ctx.precipitationProbability <= LIGHT_RAIN_PROBABILITY;
  const lightWindOrUnknown = ctx.windSpeedMs === undefined || ctx.windSpeedMs < HIGH_WIND_MS;
  if (!lowRainOrUnknown || !lightWindOrUnknown) return null;
  return {
    icon: 'default',
    text: 'Mild, dry and calm — everyday clothes, no jacket needed',
    reasonCode: 'comfortable',
  };
};

const dayNightDiffLayersRule: OutfitRule = (ctx) => {
  if (ctx.maxTemperatureC === undefined || ctx.minTemperatureC === undefined) return null;
  if (ctx.maxTemperatureC - ctx.minTemperatureC <= DAY_NIGHT_DIFF_C) return null;
  return {
    icon: 'layers',
    text: 'Big day-to-night swing — dress in layers you can shed',
    reasonCode: 'high-day-night-diff',
  };
};

const highHumidityBreathableRule: OutfitRule = (ctx) => {
  if (ctx.humidity === undefined || ctx.humidity < HIGH_HUMIDITY) return null;
  if (ctx.temperatureC < COMFY_HIGH_C) return null;
  return {
    icon: 'breathable',
    text: 'Hot and humid — choose breathable, moisture-wicking fabrics',
    reasonCode: 'high-humidity-hot',
  };
};

// ---- Rules added in v1.1 (PRD.md 7) ----
// All additions, no existing predicate touched (OCP; RULES.md 1.2 and CLAUDE.md core point 2).

/** Humidity: cold plus damp feels worse than dry cold, and needs a windproof shell, not more bulk */
const dampColdRule: OutfitRule = (ctx) => {
  if (ctx.humidity === undefined || ctx.humidity < VERY_HIGH_HUMIDITY) return null;
  if (ctx.temperatureC > DAMP_COLD_TEMP_C) return null;
  return {
    icon: 'windbreaker',
    text: 'Damp and cold — wear a waterproof shell and skip cotton layers',
    reasonCode: 'damp-cold',
  };
};

/** Humidity: a skin-protection reminder when the air is very dry */
const dryAirRule: OutfitRule = (ctx) => {
  if (ctx.humidity === undefined || ctx.humidity >= LOW_HUMIDITY) return null;
  return {
    icon: 'water',
    text: 'Dry air — moisturise and keep lip balm handy',
    reasonCode: 'dry-air',
  };
};

/** Day-night swing: warm out, cool back - comfortable at noon says little about the walk home */
const warmDayCoolNightRule: OutfitRule = (ctx) => {
  if (ctx.maxTemperatureC === undefined || ctx.minTemperatureC === undefined) return null;
  if (ctx.maxTemperatureC < WARM_DAY_MAX_C || ctx.minTemperatureC > COOL_NIGHT_MIN_C) return null;
  return {
    icon: 'jacket',
    text: 'Warm by day, cool after dark — bring a light jacket for the evening',
    reasonCode: 'warm-day-cool-night',
  };
};

/** Day-night swing: above 12 degrees, warn against dressing for the current temperature alone */
const extremeDayNightDiffRule: OutfitRule = (ctx) => {
  if (ctx.maxTemperatureC === undefined || ctx.minTemperatureC === undefined) return null;
  if (ctx.maxTemperatureC - ctx.minTemperatureC <= BIG_DAY_NIGHT_DIFF_C) return null;
  return {
    icon: 'scarf',
    text: `${Math.round(ctx.maxTemperatureC - ctx.minTemperatureC)}°C swing today — pack a scarf or knit if you are out late`,
    reasonCode: 'extreme-day-night-diff',
    value: Math.round(ctx.maxTemperatureC - ctx.minTemperatureC),
  };
};

/** UV: basic protection at the moderate band (3-6), which the high-UV rule alone did not cover */
const moderateUvRule: OutfitRule = (ctx) => {
  if (ctx.uvIndex === undefined) return null;
  if (ctx.uvIndex < MODERATE_UV_INDEX || ctx.uvIndex >= HIGH_UV_INDEX) return null;
  return {
    icon: 'sunglasses',
    text: 'Moderate UV — a hat or sunglasses if you are outside for long',
    reasonCode: 'moderate-uv',
  };
};

/** UV: at the extreme band the advice is to avoid midday sun, not merely to apply sunscreen */
const extremeUvRule: OutfitRule = (ctx) => {
  if (ctx.uvIndex === undefined || ctx.uvIndex < EXTREME_UV_INDEX) return null;
  return {
    icon: 'sunscreen',
    text: 'Extreme UV — avoid midday sun and cover up with light long sleeves',
    reasonCode: 'extreme-uv',
  };
};

/**
 * The rule list. Adding a rule means adding one entry here (OCP); existing rules stay untouched.
 */
export const OUTFIT_RULES: OutfitRule[] = [
  veryColdHeavyCoatRule,
  coldWindyScarfRule,
  mildRainyJacketRule,
  umbrellaRule,
  hotTshirtRule,
  highUvSunscreenRule,
  hotHydrationRule,
  comfortableDefaultRule,
  dayNightDiffLayersRule,
  highHumidityBreathableRule,
  // ---- Added in v1.1 ----
  dampColdRule,
  dryAirRule,
  warmDayCoolNightRule,
  extremeDayNightDiffRule,
  moderateUvRule,
  extremeUvRule,
  // ---- Coverage gaps found while testing against the real API ----
  coolDayRule,
  warmDayRule,
];

const FALLBACK_ITEM: OutfitAdviceItem = {
  icon: 'default',
  text: 'Nothing unusual today — wear whatever you normally would',
  reasonCode: 'fallback',
};

export function generateOutfitSuggestion(forecast: WeatherForecast): OutfitSuggestion {
  const ctx = buildOutfitRuleContext(forecast);
  const items = OUTFIT_RULES.map((rule) => rule(ctx)).filter((item): item is OutfitAdviceItem => item !== null);

  return {
    cityId: forecast.cityId,
    items: items.length > 0 ? items : [FALLBACK_ITEM],
    generatedAt: Date.now(),
  };
}
