import type { WeatherCondition } from '../domain/entities/WeatherForecast';
import type { OutfitIconKey } from '../domain/entities/OutfitSuggestion';

/**
 * 天氣狀況 / 穿搭建議 → 圖示（emoji）與漸層樣式的對照表。
 * 純粹的視覺呈現對照，屬於 Presentation 層關注點，不放進 Domain（見 RULES.md SRP）。
 * 圖示採用 emoji 而非圖示庫，降低個人專案的維護負擔（KISS，DESIGN.md 第 4 節允許線性風格或等效呈現）。
 */

export const CONDITION_EMOJI: Record<WeatherCondition, string> = {
  'clear-day': '☀️',
  'clear-night': '🌙',
  'partly-cloudy': '⛅',
  cloudy: '☁️',
  'light-rain': '🌦️',
  'heavy-rain': '🌧️',
  thunderstorm: '⛈️',
  snow: '🌨️',
  fog: '🌫️',
  windy: '🌬️',
  unknown: '❓',
};

export const OUTFIT_ICON_EMOJI: Record<OutfitIconKey, string> = {
  jacket: '🧥',
  'heavy-coat': '🧥',
  windbreaker: '🌬️',
  scarf: '🧣',
  't-shirt': '👕',
  umbrella: '☂️',
  sunglasses: '🕶️',
  sunscreen: '🧴',
  water: '💧',
  breathable: '👚',
  layers: '🧅',
  default: '👔',
};

/**
 * 依天氣狀況決定卡片背景漸層 class（見 DESIGN.md 1.1）。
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
    case 'thunderstorm':
      return 'gradient-rain';
    case 'partly-cloudy':
    case 'cloudy':
    case 'snow':
    case 'fog':
    case 'windy':
    case 'unknown':
    default:
      return 'gradient-cloudy';
  }
}
