import { describe, expect, it } from 'vitest';
import { celsiusToFahrenheit, fahrenheitToCelsius, formatTemperature } from '../../src/shared/temperature';

describe('temperature 轉換', () => {
  it('攝氏 0 度等於華氏 32 度', () => {
    expect(celsiusToFahrenheit(0)).toBe(32);
  });

  it('攝氏 100 度等於華氏 212 度', () => {
    expect(celsiusToFahrenheit(100)).toBe(212);
  });

  it('負溫度也能正確轉換', () => {
    expect(celsiusToFahrenheit(-40)).toBe(-40);
    expect(fahrenheitToCelsius(-40)).toBe(-40);
  });

  it('華氏轉攝氏與攝氏轉華氏互為反函式', () => {
    expect(fahrenheitToCelsius(celsiusToFahrenheit(21.5))).toBeCloseTo(21.5, 5);
  });

  it('formatTemperature 依單位四捨五入並附上符號', () => {
    expect(formatTemperature(21.6, 'C')).toBe('22°C');
    expect(formatTemperature(0, 'C')).toBe('0°C');
    expect(formatTemperature(0, 'F')).toBe('32°F');
  });
});
