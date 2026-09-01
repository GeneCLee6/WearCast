/**
 * 溫度單位轉換，集中管理（DRY，見 RULES.md 第 2 節）。
 * 所有需要顯示溫度的元件都必須呼叫這裡的函式，禁止在元件內各自寫 `* 9/5 + 32`。
 */

export type TemperatureUnit = 'C' | 'F';

export function celsiusToFahrenheit(celsius: number): number {
  return celsius * (9 / 5) + 32;
}

export function fahrenheitToCelsius(fahrenheit: number): number {
  return (fahrenheit - 32) * (5 / 9);
}

/** 依單位格式化溫度顯示，統一四捨五入到整數並附上單位符號 */
export function formatTemperature(celsius: number, unit: TemperatureUnit): string {
  const value = unit === 'F' ? celsiusToFahrenheit(celsius) : celsius;
  return `${Math.round(value)}°${unit}`;
}
