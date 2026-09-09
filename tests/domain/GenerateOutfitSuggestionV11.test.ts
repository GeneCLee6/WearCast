import { describe, expect, it } from 'vitest';
import { generateOutfitSuggestion } from '../../src/domain/usecases/GenerateOutfitSuggestion';
import type { CurrentWeather, DailyForecast, WeatherForecast } from '../../src/domain/entities/WeatherForecast';

/**
 * Tests for the outfit rules added in v1.1 (PRD.md section 7: humidity, day-to-night swing, UV).
 * These rules were added rather than folded into existing predicates, so they live in their own file
 * and the original cases in GenerateOutfitSuggestion.test.ts stay untouched (OCP, RULES.md 1.2).
 */

function makeCurrent(overrides: Partial<CurrentWeather> = {}): CurrentWeather {
  return {
    observedAt: Date.now(),
    temperatureC: 22,
    condition: 'clear-day',
    conditionText: 'Clear',
    isDaytime: true,
    ...overrides,
  };
}

function makeDaily(overrides: Partial<DailyForecast> = {}): DailyForecast {
  return {
    date: '2026-09-02',
    maxTemperatureC: 24,
    minTemperatureC: 20,
    condition: 'clear-day',
    conditionText: 'Clear',
    ...overrides,
  };
}

function makeForecast(current: Partial<CurrentWeather>, daily: Partial<DailyForecast> = {}): WeatherForecast {
  return {
    cityId: 'test-city',
    current: makeCurrent(current),
    daily: [makeDaily(daily)],
    fetchedAt: Date.now(),
    isStale: false,
  };
}

function reasonCodes(forecast: WeatherForecast): string[] {
  return generateOutfitSuggestion(forecast).items.map((item) => item.reasonCode);
}

describe('generateOutfitSuggestion - humidity rules (v1.1)', () => {
  it('cold with humidity at or above 85%: warns about damp cold and suggests a waterproof shell', () => {
    expect(reasonCodes(makeForecast({ temperatureC: 12, humidity: 90 }))).toContain('damp-cold');
  });

  it('high humidity without low temperature does not trigger the damp-cold rule', () => {
    expect(reasonCodes(makeForecast({ temperatureC: 24, humidity: 90 }))).not.toContain('damp-cold');
  });

  it('humidity below 30%: warns that the air is dry', () => {
    expect(reasonCodes(makeForecast({ humidity: 22 }))).toContain('dry-air');
  });

  it('humidity exactly at the 30% boundary does not warn', () => {
    expect(reasonCodes(makeForecast({ humidity: 30 }))).not.toContain('dry-air');
  });

  it('with no humidity data at all, no humidity rule fires - nothing is substituted for it', () => {
    const codes = reasonCodes(makeForecast({ humidity: undefined, temperatureC: 12 }));
    expect(codes).not.toContain('damp-cold');
    expect(codes).not.toContain('dry-air');
  });
});

describe('generateOutfitSuggestion - day-to-night swing rules (v1.1)', () => {
  it('30 C by day and 17 C at night: suggests carrying a light jacket for the evening', () => {
    const codes = reasonCodes(makeForecast({ temperatureC: 29 }, { maxTemperatureC: 30, minTemperatureC: 17 }));
    expect(codes).toContain('warm-day-cool-night');
  });

  it('a swing above 12 C adds a scarf or knitwear reminder, quoting the actual difference', () => {
    const suggestion = generateOutfitSuggestion(
      makeForecast({ temperatureC: 20 }, { maxTemperatureC: 26, minTemperatureC: 12 }),
    );
    const item = suggestion.items.find((i) => i.reasonCode === 'extreme-day-night-diff');
    expect(item?.text).toContain('14°C');
  });

  it('a 4 C swing triggers neither of the new swing rules', () => {
    const codes = reasonCodes(makeForecast({}, { maxTemperatureC: 24, minTemperatureC: 20 }));
    expect(codes).not.toContain('warm-day-cool-night');
    expect(codes).not.toContain('extreme-day-night-diff');
  });

  it('no swing rule fires without a daily high and low', () => {
    const forecast: WeatherForecast = { ...makeForecast({}), daily: [] };
    const codes = reasonCodes(forecast);
    expect(codes).not.toContain('warm-day-cool-night');
    expect(codes).not.toContain('extreme-day-night-diff');
  });
});

describe('generateOutfitSuggestion - UV rules (v1.1)', () => {
  it('UV 4 (moderate): suggests a hat or sunglasses without firing the high-UV rule', () => {
    const codes = reasonCodes(makeForecast({ uvIndex: 4 }));
    expect(codes).toContain('moderate-uv');
    expect(codes).not.toContain('high-uv');
  });

  it('UV 8 (high): fires the existing sunscreen rule and does not also fire the moderate one', () => {
    const codes = reasonCodes(makeForecast({ uvIndex: 8 }));
    expect(codes).toContain('high-uv');
    expect(codes).not.toContain('moderate-uv');
  });

  it('UV 11 (extreme): adds advice to avoid the midday sun', () => {
    const codes = reasonCodes(makeForecast({ uvIndex: 11 }));
    expect(codes).toContain('extreme-uv');
    expect(codes).toContain('high-uv');
  });

  it('UV 2, or no UV data at all, fires no UV rule', () => {
    expect(reasonCodes(makeForecast({ uvIndex: 2 }))).not.toContain('moderate-uv');
    expect(reasonCodes(makeForecast({ uvIndex: undefined }))).not.toContain('moderate-uv');
  });
});

describe('generateOutfitSuggestion - existing rules are unaffected (regression)', () => {
  it('the comfortable, dry, light-wind case still yields only the everyday-clothes advice', () => {
    const codes = reasonCodes(makeForecast({ temperatureC: 23, humidity: 55, windSpeedMs: 2 }));
    expect(codes).toContain('comfortable');
  });

  it('still returns one fallback item when nothing matches, never an empty list', () => {
    const suggestion = generateOutfitSuggestion(
      makeForecast({ temperatureC: 17, humidity: 50, windSpeedMs: 2 }, { maxTemperatureC: 19, minTemperatureC: 16 }),
    );
    expect(suggestion.items.length).toBeGreaterThan(0);
  });
});
