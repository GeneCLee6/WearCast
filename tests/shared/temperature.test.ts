import { describe, expect, it } from 'vitest';
import { celsiusToFahrenheit, fahrenheitToCelsius, formatTemperature } from '../../src/shared/temperature';

describe('temperature conversion', () => {
  it('0 C is 32 F', () => {
    expect(celsiusToFahrenheit(0)).toBe(32);
  });

  it('100 C is 212 F', () => {
    expect(celsiusToFahrenheit(100)).toBe(212);
  });

  it('converts negative temperatures correctly', () => {
    expect(celsiusToFahrenheit(-40)).toBe(-40);
    expect(fahrenheitToCelsius(-40)).toBe(-40);
  });

  it('the two conversions are inverses of each other', () => {
    expect(fahrenheitToCelsius(celsiusToFahrenheit(21.5))).toBeCloseTo(21.5, 5);
  });

  it('formatTemperature rounds and appends the unit symbol', () => {
    expect(formatTemperature(21.6, 'C')).toBe('22°C');
    expect(formatTemperature(0, 'C')).toBe('0°C');
    expect(formatTemperature(0, 'F')).toBe('32°F');
  });
});
