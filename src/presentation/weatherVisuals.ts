import type { WeatherCondition } from '../domain/entities/WeatherForecast';
import type { OutfitIconKey } from '../domain/entities/OutfitSuggestion';

// Meteocons（@bybas/weather-icons，MIT）。以 SVG 檔匯入，Vite 會轉成 URL，
// 由 vite-plugin-pwa 一併預先快取，離線也能顯示。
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
 * 天氣狀況 / 穿搭建議 → 圖示與漸層樣式的對照表。
 * 純粹的視覺呈現對照，屬於 Presentation 層關注點，不放進 Domain（見 RULES.md SRP）。
 *
 * 為什麼改用 Meteocons 而不是 emoji：
 * emoji 由「使用者的作業系統」決定字形，同一個 ☀️ 在 Windows / macOS / Android 上長得完全不同，
 * 既無法維持設計一致性，在部分平台上也相當粗糙。這不只是美觀問題，而是跨平台呈現的正確性問題。
 * Meteocons 是 MIT 授權的 SVG，跟著專案一起出貨，任何裝置看到的都一樣。
 */

/** 天氣狀況 → Meteocons 圖示的 URL。這是全專案唯一的對照點，Domain 的 WeatherCondition 不因此改變。 */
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

/** 天氣狀況的英文可讀描述，作為圖示的替代文字（無障礙） */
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
 * 穿搭建議圖示：使用 lucide-react 的圖示名稱（線性風格，與 DESIGN.md 第 4 節一致）。
 * 這裡只存「名稱」，實際元件由 OutfitSuggestionCard 對應，避免這個純資料模組 import React。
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
 * 依天氣狀況決定卡片背景漸層 class（見 DESIGN.md 1.4）。
 * 呼叫端需另外處理「Dark Mode 一律套用夜間漸層」的規則（DESIGN.md 第 5 節），
 * 這裡只負責「白天情境下，依天氣狀況決定漸層」的對照。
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
    // 雷雨與一般降雨分開：兩者的體感與該做的準備完全不同，卡片顏色不該一樣
    case 'thunderstorm':
      return 'gradient-thunderstorm';
    case 'snow':
      return 'gradient-snow';
    // 「多雲時晴」是最常出現的天氣，若和陰天共用同一個灰色漸層，
    // 整個 App 大多數時候看起來都一樣。給它自己的色調才有辨識度。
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
 * 依溫度取得對應的刻度色（供預報溫度條的漸層使用）。
 * 門檻與 GenerateOutfitSuggestion 的體感分級大致對齊，但這裡純粹是視覺對照。
 */
export function temperatureScaleVar(celsius: number): string {
  if (celsius < 10) return 'var(--temp-cold)';
  if (celsius < 20) return 'var(--temp-mild)';
  if (celsius < 28) return 'var(--temp-warm)';
  return 'var(--temp-hot)';
}
