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
// ---- v1.1 新增規則使用的門檻值（見 PRD.md 第 7 節：濕度、日夜溫差、紫外線的規則擴充）----
const EXTREME_UV_INDEX = 10; // WHO 紫外線指數 11+ 為「極高」，10 起就建議避開正午外出
const MODERATE_UV_INDEX = 3; // WHO 定義 3–5 為「中量級」，開始需要基本防曬
const LOW_HUMIDITY = 30; // 低於此值屬乾燥空氣，皮膚/嘴唇容易乾裂
const VERY_HIGH_HUMIDITY = 85; // 接近飽和，衣物不易乾、體感更悶或更濕冷
const DAMP_COLD_TEMP_C = 15; // 濕冷體感的溫度上限
const BIG_DAY_NIGHT_DIFF_C = 12; // 比 DAY_NIGHT_DIFF_C 更極端的溫差
const WARM_DAY_MAX_C = 28; // 白天偏熱
const COOL_NIGHT_MIN_C = 18; // 但夜裡明顯轉涼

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

// ---- v1.1 新增規則（PRD.md 第 7 節）----
// 全部都是「新增」而非修改既有判斷式，符合 OCP（見 RULES.md 1.2、CLAUDE.md 核心賣點第 2 點）。

/** 濕度：低溫 + 高濕＝濕冷，體感比乾冷更難受，需要防風防水而非只是厚 */
const dampColdRule: OutfitRule = (ctx) => {
  if (ctx.humidity === undefined || ctx.humidity < VERY_HIGH_HUMIDITY) return null;
  if (ctx.temperatureC > DAMP_COLD_TEMP_C) return null;
  return {
    icon: 'windbreaker',
    text: '又濕又冷，建議穿防風防水外套，並避免棉質內搭（濕了不易乾）',
    reasonCode: 'damp-cold',
  };
};

/** 濕度：空氣過於乾燥時的皮膚防護提醒 */
const dryAirRule: OutfitRule = (ctx) => {
  if (ctx.humidity === undefined || ctx.humidity >= LOW_HUMIDITY) return null;
  return {
    icon: 'water',
    text: '空氣乾燥，建議加強保濕並隨身攜帶護唇膏',
    reasonCode: 'dry-air',
  };
};

/** 日夜溫差：白天熱、夜裡涼的典型情境，提醒「出門時不冷不代表回家時不冷」 */
const warmDayCoolNightRule: OutfitRule = (ctx) => {
  if (ctx.maxTemperatureC === undefined || ctx.minTemperatureC === undefined) return null;
  if (ctx.maxTemperatureC < WARM_DAY_MAX_C || ctx.minTemperatureC > COOL_NIGHT_MIN_C) return null;
  return {
    icon: 'jacket',
    text: '白天熱、入夜轉涼，若會待到晚上建議多帶一件薄外套',
    reasonCode: 'warm-day-cool-night',
  };
};

/** 日夜溫差：溫差極端（超過 12 度）時，提醒別只看當下溫度決定穿著 */
const extremeDayNightDiffRule: OutfitRule = (ctx) => {
  if (ctx.maxTemperatureC === undefined || ctx.minTemperatureC === undefined) return null;
  if (ctx.maxTemperatureC - ctx.minTemperatureC <= BIG_DAY_NIGHT_DIFF_C) return null;
  return {
    icon: 'scarf',
    text: `今日溫差達 ${Math.round(ctx.maxTemperatureC - ctx.minTemperatureC)}°C，早出晚歸建議多備圍巾或針織外套`,
    reasonCode: 'extreme-day-night-diff',
  };
};

/** 紫外線：中量級（3–6）的基本防曬提醒，補上原本只涵蓋「偏高」的缺口 */
const moderateUvRule: OutfitRule = (ctx) => {
  if (ctx.uvIndex === undefined) return null;
  if (ctx.uvIndex < MODERATE_UV_INDEX || ctx.uvIndex >= HIGH_UV_INDEX) return null;
  return {
    icon: 'sunglasses',
    text: '紫外線中量級，長時間在戶外建議戴帽子或太陽眼鏡',
    reasonCode: 'moderate-uv',
  };
};

/** 紫外線：極高時不只是防曬，而是應該避開正午時段 */
const extremeUvRule: OutfitRule = (ctx) => {
  if (ctx.uvIndex === undefined || ctx.uvIndex < EXTREME_UV_INDEX) return null;
  return {
    icon: 'sunscreen',
    text: '紫外線極強，建議避開正午時段外出，並穿著長袖薄外套遮陽',
    reasonCode: 'extreme-uv',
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
  // ---- v1.1 新增 ----
  dampColdRule,
  dryAirRule,
  warmDayCoolNightRule,
  extremeDayNightDiffRule,
  moderateUvRule,
  extremeUvRule,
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
