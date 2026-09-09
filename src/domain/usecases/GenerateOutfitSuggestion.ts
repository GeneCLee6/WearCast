import type { OutfitAdviceItem, OutfitSuggestion } from '../entities/OutfitSuggestion';
import type { WeatherForecast } from '../entities/WeatherForecast';

/**
 * GenerateOutfitSuggestion：純函式邏輯，輸入 WeatherForecast，輸出 OutfitSuggestion。
 * 不依賴任何 I/O（不碰網路、不碰儲存、不碰 UI），是產品的核心賣點（見 PRD.md 3.3 / CLAUDE.md 核心賣點段落）。
 *
 * 設計方式：規則清單（strategy list）。每條規則是一個獨立函式：輸入天氣情境、輸出建議或 null。
 * 新增規則只需在 RULES 陣列新增一項，不需要改動既有規則的判斷邏輯（OCP，見 RULES.md 1.2）。
 *
 * 文字語言：介面為英文，因此建議文字直接寫英文（見 src/presentation/strings.ts 的說明）。
 * 每條建議都帶有穩定的 `reasonCode`，日後若要多語系，Presentation 層可用 reasonCode 對應
 * 各語言的字串，不需要改動這裡的任何判斷式。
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
 * 溫暖但還沒到「熱」的區間（26 < t ≤ 30）。
 *
 * 為什麼需要這條規則：`comfortableDefaultRule` 只涵蓋 20–26，`hotTshirtRule` 只涵蓋 > 30，
 * 中間這段沒有任何溫度規則會觸發。實測真實 API 時，新竹剛好回傳 30.0°C、濕度 60%，
 * 結果整張穿搭卡只顯示 fallback 的「今天沒什麼特別的」——而 27–30°C 明明是需要建議的天氣。
 * 這是規則涵蓋範圍的缺口，不是判斷式錯誤，因此依 OCP 以「新增規則」補齊（見 RULES.md 1.2）。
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

// ---- v1.1 新增規則（PRD.md 第 7 節）----
// 全部都是「新增」而非修改既有判斷式，符合 OCP（見 RULES.md 1.2、CLAUDE.md 核心賣點第 2 點）。

/** 濕度：低溫 + 高濕＝濕冷，體感比乾冷更難受，需要防風防水而非只是厚 */
const dampColdRule: OutfitRule = (ctx) => {
  if (ctx.humidity === undefined || ctx.humidity < VERY_HIGH_HUMIDITY) return null;
  if (ctx.temperatureC > DAMP_COLD_TEMP_C) return null;
  return {
    icon: 'windbreaker',
    text: 'Damp and cold — wear a waterproof shell and skip cotton layers',
    reasonCode: 'damp-cold',
  };
};

/** 濕度：空氣過於乾燥時的皮膚防護提醒 */
const dryAirRule: OutfitRule = (ctx) => {
  if (ctx.humidity === undefined || ctx.humidity >= LOW_HUMIDITY) return null;
  return {
    icon: 'water',
    text: 'Dry air — moisturise and keep lip balm handy',
    reasonCode: 'dry-air',
  };
};

/** 日夜溫差：白天熱、夜裡涼的典型情境，提醒「出門時不冷不代表回家時不冷」 */
const warmDayCoolNightRule: OutfitRule = (ctx) => {
  if (ctx.maxTemperatureC === undefined || ctx.minTemperatureC === undefined) return null;
  if (ctx.maxTemperatureC < WARM_DAY_MAX_C || ctx.minTemperatureC > COOL_NIGHT_MIN_C) return null;
  return {
    icon: 'jacket',
    text: 'Warm by day, cool after dark — bring a light jacket for the evening',
    reasonCode: 'warm-day-cool-night',
  };
};

/** 日夜溫差：溫差極端（超過 12 度）時，提醒別只看當下溫度決定穿著 */
const extremeDayNightDiffRule: OutfitRule = (ctx) => {
  if (ctx.maxTemperatureC === undefined || ctx.minTemperatureC === undefined) return null;
  if (ctx.maxTemperatureC - ctx.minTemperatureC <= BIG_DAY_NIGHT_DIFF_C) return null;
  return {
    icon: 'scarf',
    text: `${Math.round(ctx.maxTemperatureC - ctx.minTemperatureC)}°C swing today — pack a scarf or knit if you are out late`,
    reasonCode: 'extreme-day-night-diff',
  };
};

/** 紫外線：中量級（3–6）的基本防曬提醒，補上原本只涵蓋「偏高」的缺口 */
const moderateUvRule: OutfitRule = (ctx) => {
  if (ctx.uvIndex === undefined) return null;
  if (ctx.uvIndex < MODERATE_UV_INDEX || ctx.uvIndex >= HIGH_UV_INDEX) return null;
  return {
    icon: 'sunglasses',
    text: 'Moderate UV — a hat or sunglasses if you are outside for long',
    reasonCode: 'moderate-uv',
  };
};

/** 紫外線：極高時不只是防曬，而是應該避開正午時段 */
const extremeUvRule: OutfitRule = (ctx) => {
  if (ctx.uvIndex === undefined || ctx.uvIndex < EXTREME_UV_INDEX) return null;
  return {
    icon: 'sunscreen',
    text: 'Extreme UV — avoid midday sun and cover up with light long sleeves',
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
  // ---- 實測真實 API 後補齊的涵蓋缺口 ----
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
