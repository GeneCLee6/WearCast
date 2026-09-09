/**
 * Temperature unit conversion, centralised (DRY, RULES.md 2).
 * Every component that displays a temperature calls these functions. Writing `* 9/5 + 32` inline is
 * forbidden.
 */

export type TemperatureUnit = 'C' | 'F';

export function celsiusToFahrenheit(celsius: number): number {
  return celsius * (9 / 5) + 32;
}

export function fahrenheitToCelsius(fahrenheit: number): number {
  return (fahrenheit - 32) * (5 / 9);
}

/** Format a temperature for display: rounded to a whole number with its unit symbol */
export function formatTemperature(celsius: number, unit: TemperatureUnit): string {
  const value = unit === 'F' ? celsiusToFahrenheit(celsius) : celsius;
  return `${Math.round(value)}°${unit}`;
}
