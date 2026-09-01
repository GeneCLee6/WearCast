import type { OutfitAdviceItem, OutfitSuggestion } from '../entities/OutfitSuggestion';
import type { WeatherForecast } from '../entities/WeatherForecast';

/**
 * GenerateOutfitSuggestion：純函式邏輯，輸入 WeatherForecast，輸出 OutfitSuggestion。
 * 不依賴任何 I/O（不碰網路、不碰儲存、不碰 UI），是產品的核心賣點（見 PRD.md 3.3 / CLAUDE.md 核心賣點段落）。
 *
 * 設計方式：規則清單（strategy list）。每條規則是一個獨立函式：輸入天氣情境、輸出建議或 null。
 * 新增規則只需在 RULES 陣列新增一項，不需要改動既有規則的判斷邏輯（OCP，見 RULES.md 1.2）。
 */

// ---- 判斷門檻值（集中於此，不散落在各規則函式中各自硬編碼，見 RULES.md 第 2 節 DRY）----
const VERY_COLD_TEMP_C = 10;
const MILD_LOW_C = 15;
const MILD_HIGH_C = 20;
const COMFY_LOW_C = 20;
const COMFY_HIGH_C = 26;
const HOT_TEMP_C = 30;
const HIGH_RAIN_PROBABILITY = 60;
const LIGHT_RAIN_PROBABILITY = 30;
const HIGH_WIND_MS = 8; // 約蒲福風級 5 級（清勁風），會明顯感受到風阻
const HIGH_HUMIDITY = 70;
const HIGH_UV_INDEX = 7;
const DAY_NIGHT_DIFF_C = 8;

/** 規則運算所需的正規化情境（把 WeatherForecast 攤平成規則好判斷的形狀） */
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

// ---- 規則清單：每條規則獨立、互不修改（OCP）----

const veryColdHeavyCoatRule: OutfitRule = (ctx) => {
  if (ctx.temperatureC >= VERY_COLD_TEMP_C) return null;
  return {
    icon: 'heavy-coat',
    text: '氣溫低於 10°C，建議穿著厚外套保暖',
    reasonCode: 'very-cold',
  };
};

const coldWindyScarfRule: OutfitRule = (ctx) => {
  if (ctx.temperatureC >= VERY_COLD_TEMP_C) return null;
  if (ctx.windSpeedMs === undefined || ctx.windSpeedMs < HIGH_WIND_MS) return null;
  return {
    icon: 'scarf',
    text: '風速較大且氣溫低，建議加圍巾並選擇防風外套',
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
    text: '氣溫稍涼且降雨機率高，建議穿薄外套',
    reasonCode: 'mild-and-rainy',
  };
};

const umbrellaRule: OutfitRule = (ctx) => {
  if (ctx.precipitationProbability === undefined || ctx.precipitationProbability <= HIGH_RAIN_PROBABILITY) {
    return null;
  }
  return {
    icon: 'umbrella',
    text: `降雨機率達 ${ctx.precipitationProbability}%，記得攜帶雨具`,
    reasonCode: 'high-rain-probability',
  };
};

const hotTshirtRule: OutfitRule = (ctx) => {
  if (ctx.temperatureC <= HOT_TEMP_C) return null;
  return {
    icon: 't-shirt',
    text: '氣溫偏高，建議穿著短袖透氣衣物',
    reasonCode: 'hot',
  };
};

const highUvSunscreenRule: OutfitRule = (ctx) => {
  if (ctx.uvIndex === undefined || ctx.uvIndex < HIGH_UV_INDEX) return null;
  return {
    icon: 'sunscreen',
    text: '紫外線指數偏高，建議擦防曬乳並配戴太陽眼鏡',
    reasonCode: 'high-uv',
  };
};

const hotHydrationRule: OutfitRule = (ctx) => {
  if (ctx.temperatureC <= HOT_TEMP_C) return null;
  return {
    icon: 'water',
    text: '天氣炎熱，記得多補充水分',
    reasonCode: 'hot-hydration',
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
    text: '氣溫舒適、無雨微風，一般日常穿著即可，不需外套',
    reasonCode: 'comfortable',
  };
};

const dayNightDiffLayersRule: OutfitRule = (ctx) => {
  if (ctx.maxTemperatureC === undefined || ctx.minTemperatureC === undefined) return null;
  if (ctx.maxTemperatureC - ctx.minTemperatureC <= DAY_NIGHT_DIFF_C) return null;
  return {
    icon: 'layers',
    text: '早晚溫差大，建議洋蔥式穿搭，方便隨時增減衣物',
    reasonCode: 'high-day-night-diff',
  };
};

const highHumidityBreathableRule: OutfitRule = (ctx) => {
  if (ctx.humidity === undefined || ctx.humidity < HIGH_HUMIDITY) return null;
  if (ctx.temperatureC < COMFY_HIGH_C) return null;
  return {
    icon: 'breathable',
    text: '高溫高濕，建議選擇透氣排汗材質的衣物',
    reasonCode: 'high-humidity-hot',
  };
};

/**
 * 規則清單。新增規則時只需在此陣列新增一項（OCP），不需要修改既有規則。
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
];

const FALLBACK_ITEM: OutfitAdviceItem = {
  icon: 'default',
  text: '目前天氣條件溫和，依個人習慣穿著即可',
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
