import { describe, expect, it } from 'vitest';
import { generateOutfitSuggestion } from '../../src/domain/usecases/GenerateOutfitSuggestion';
import type { CurrentWeather, DailyForecast, WeatherForecast } from '../../src/domain/entities/WeatherForecast';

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

describe('generateOutfitSuggestion', () => {
  it('15-20 C with rain above 60%: a light jacket and an umbrella', () => {
    const forecast = makeForecast(
      { temperatureC: 18 },
      { precipitationProbability: 75, maxTemperatureC: 19, minTemperatureC: 16 },
    );

    const suggestion = generateOutfitSuggestion(forecast);
    const reasonCodes = suggestion.items.map((i) => i.reasonCode);

    expect(reasonCodes).toContain('mild-and-rainy');
    expect(reasonCodes).toContain('high-rain-probability');
    expect(suggestion.items.some((i) => i.icon === 'jacket')).toBe(true);
    expect(suggestion.items.some((i) => i.icon === 'umbrella')).toBe(true);
  });

  it('above 30 C, clear, high UV: short sleeves, sun protection and hydration', () => {
    const forecast = makeForecast(
      { temperatureC: 33, uvIndex: 9, condition: 'clear-day' },
      { maxTemperatureC: 34, minTemperatureC: 28 },
    );

    const suggestion = generateOutfitSuggestion(forecast);
    const reasonCodes = suggestion.items.map((i) => i.reasonCode);

    expect(reasonCodes).toContain('hot');
    expect(reasonCodes).toContain('high-uv');
    expect(reasonCodes).toContain('hot-hydration');
    expect(suggestion.items.some((i) => i.icon === 't-shirt')).toBe(true);
    expect(suggestion.items.some((i) => i.icon === 'sunscreen')).toBe(true);
    expect(suggestion.items.some((i) => i.icon === 'water')).toBe(true);
  });

  it('below 10 C with strong wind: a heavy or windproof coat, and a scarf', () => {
    const forecast = makeForecast(
      { temperatureC: 5, windSpeedMs: 12 },
      { maxTemperatureC: 8, minTemperatureC: 3 },
    );

    const suggestion = generateOutfitSuggestion(forecast);
    const reasonCodes = suggestion.items.map((i) => i.reasonCode);

    expect(reasonCodes).toContain('very-cold');
    expect(reasonCodes).toContain('cold-and-windy');
    expect(suggestion.items.some((i) => i.icon === 'heavy-coat')).toBe(true);
    expect(suggestion.items.some((i) => i.icon === 'scarf')).toBe(true);
  });

  it('20-26 C, dry, light wind: everyday clothes, no jacket', () => {
    const forecast = makeForecast(
      { temperatureC: 23, windSpeedMs: 2, precipitationProbability: 5 },
      { precipitationProbability: 5, maxTemperatureC: 25, minTemperatureC: 21 },
    );

    const suggestion = generateOutfitSuggestion(forecast);
    const reasonCodes = suggestion.items.map((i) => i.reasonCode);

    expect(reasonCodes).toContain('comfortable');
    expect(suggestion.items.some((i) => i.icon === 'jacket' || i.icon === 'heavy-coat')).toBe(false);
  });

  it('a day-to-night swing above 8 C: dress in layers', () => {
    const forecast = makeForecast(
      { temperatureC: 22 },
      { maxTemperatureC: 28, minTemperatureC: 17 },
    );

    const suggestion = generateOutfitSuggestion(forecast);
    const reasonCodes = suggestion.items.map((i) => i.reasonCode);

    expect(reasonCodes).toContain('high-day-night-diff');
    expect(suggestion.items.some((i) => i.icon === 'layers')).toBe(true);
  });

  it('hot and humid: breathable fabrics', () => {
    const forecast = makeForecast(
      { temperatureC: 29, humidity: 85 },
      { maxTemperatureC: 31, minTemperatureC: 27 },
    );

    const suggestion = generateOutfitSuggestion(forecast);
    expect(suggestion.items.some((i) => i.reasonCode === 'high-humidity-hot')).toBe(true);
  });

  it('returns the fallback advice rather than an empty list when no rule fires', () => {
    // Exactly 15 C, no rain, no wind data, a small swing - deliberately outside every rule's band
    const forecast = makeForecast(
      { temperatureC: 15, precipitationProbability: 0 },
      { maxTemperatureC: 16, minTemperatureC: 14, precipitationProbability: 0 },
    );

    const suggestion = generateOutfitSuggestion(forecast);
    expect(suggestion.items.length).toBeGreaterThan(0);
  });

  it('warm but not hot (26 < t <= 30) still gets advice and never falls through to the fallback', () => {
    // Regression test: testing against the real API, Hsinchu returned 30.0 C at 60% humidity.
    // Neither comfortable (20-26) nor hot (>30) fired, leaving the card with only the fallback.
    const forecast = makeForecast(
      { temperatureC: 30, humidity: 60, precipitationProbability: 0 },
      { maxTemperatureC: 30, minTemperatureC: 25, precipitationProbability: 0 },
    );

    const suggestion = generateOutfitSuggestion(forecast);
    expect(suggestion.items.some((i) => i.reasonCode === 'warm')).toBe(true);
    expect(suggestion.items.some((i) => i.reasonCode === 'fallback')).toBe(false);
  });

  it('warm rule boundaries: 26 does not fire, 30 does, and above 30 the hot rule takes over', () => {
    const at = (temperatureC: number) =>
      generateOutfitSuggestion(
        makeForecast(
          { temperatureC, humidity: 60, precipitationProbability: 0 },
          { maxTemperatureC: temperatureC, minTemperatureC: temperatureC - 4, precipitationProbability: 0 },
        ),
      ).items.map((i) => i.reasonCode);

    expect(at(26)).not.toContain('warm');
    expect(at(30)).toContain('warm');
    expect(at(31)).not.toContain('warm');
    expect(at(31)).toContain('hot');
  });

  it('cool and dry (10 <= t < 20) still gets advice and never falls through to the fallback', () => {
    // Regression test: Melbourne at 12 C, dry, low UV produced only the fallback. veryCold covers
    // below 10, mildRainy needs rain above 60%, and comfortable starts at 20 - so the most common
    // band in both default cities had no temperature rule at all.
    const forecast = makeForecast(
      { temperatureC: 12, humidity: 70, precipitationProbability: 5 },
      { maxTemperatureC: 13, minTemperatureC: 10, precipitationProbability: 5 },
    );

    const suggestion = generateOutfitSuggestion(forecast);
    expect(suggestion.items.some((i) => i.reasonCode === 'cool')).toBe(true);
    expect(suggestion.items.some((i) => i.reasonCode === 'fallback')).toBe(false);
  });

  it('cool rule boundaries: 9 stays with the very-cold rule, 10 and 19 are cool, 20 is comfortable', () => {
    const codesAt = (temperatureC: number) =>
      generateOutfitSuggestion(
        makeForecast(
          { temperatureC, humidity: 60, precipitationProbability: 0 },
          { maxTemperatureC: temperatureC, minTemperatureC: temperatureC - 2, precipitationProbability: 0 },
        ),
      ).items.map((i) => i.reasonCode);

    expect(codesAt(9)).toContain('very-cold');
    expect(codesAt(9)).not.toContain('cool');
    expect(codesAt(10)).toContain('cool');
    expect(codesAt(19)).toContain('cool');
    expect(codesAt(20)).not.toContain('cool');
  });

  it('the output cityId matches the input forecast', () => {
    const forecast = makeForecast({ temperatureC: 22 });
    const suggestion = generateOutfitSuggestion(forecast);
    expect(suggestion.cityId).toBe(forecast.cityId);
  });
});
