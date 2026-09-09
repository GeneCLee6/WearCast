import { describe, expect, it } from 'vitest';
import { generateOutfitSuggestion } from '../../src/domain/usecases/GenerateOutfitSuggestion';
import type { CurrentWeather, DailyForecast, WeatherForecast } from '../../src/domain/entities/WeatherForecast';

function makeCurrent(overrides: Partial<CurrentWeather> = {}): CurrentWeather {
  return {
    observedAt: Date.now(),
    temperatureC: 22,
    condition: 'clear-day',
    conditionText: '晴朗',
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
    conditionText: '晴朗',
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
  it('攝氏 15–20 度、降雨機率 > 60%：建議薄外套並攜帶雨具', () => {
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

  it('攝氏 > 30 度、晴朗、紫外線高：建議短袖、防曬、太陽眼鏡、多補水', () => {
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

  it('攝氏 < 10 度、風速高：建議厚外套/防風外套、圍巾', () => {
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

  it('攝氏 20–26 度、無雨、微風：建議一般日常穿著即可，免外套', () => {
    const forecast = makeForecast(
      { temperatureC: 23, windSpeedMs: 2, precipitationProbability: 5 },
      { precipitationProbability: 5, maxTemperatureC: 25, minTemperatureC: 21 },
    );

    const suggestion = generateOutfitSuggestion(forecast);
    const reasonCodes = suggestion.items.map((i) => i.reasonCode);

    expect(reasonCodes).toContain('comfortable');
    expect(suggestion.items.some((i) => i.icon === 'jacket' || i.icon === 'heavy-coat')).toBe(false);
  });

  it('早晚溫差 > 8 度：建議洋蔥式穿搭', () => {
    const forecast = makeForecast(
      { temperatureC: 22 },
      { maxTemperatureC: 28, minTemperatureC: 17 },
    );

    const suggestion = generateOutfitSuggestion(forecast);
    const reasonCodes = suggestion.items.map((i) => i.reasonCode);

    expect(reasonCodes).toContain('high-day-night-diff');
    expect(suggestion.items.some((i) => i.icon === 'layers')).toBe(true);
  });

  it('高溫高濕：建議透氣衣著', () => {
    const forecast = makeForecast(
      { temperatureC: 29, humidity: 85 },
      { maxTemperatureC: 31, minTemperatureC: 27 },
    );

    const suggestion = generateOutfitSuggestion(forecast);
    expect(suggestion.items.some((i) => i.reasonCode === 'high-humidity-hot')).toBe(true);
  });

  it('沒有任何規則觸發時，回傳 fallback 建議而非空清單', () => {
    // 15 度整、無雨、無風速資料、日夜溫差小 —— 刻意落在所有規則區間之外
    const forecast = makeForecast(
      { temperatureC: 15, precipitationProbability: 0 },
      { maxTemperatureC: 16, minTemperatureC: 14, precipitationProbability: 0 },
    );

    const suggestion = generateOutfitSuggestion(forecast);
    expect(suggestion.items.length).toBeGreaterThan(0);
  });

  it('溫暖但未達炎熱（26 < t ≤ 30）也要給建議，不可落到 fallback', () => {
    // 迴歸測試：實測真實 API 時新竹回傳 30.0°C、濕度 60%，
    // 當時 comfortable(20–26) 與 hot(>30) 都不觸發，整張卡只剩 fallback。
    const forecast = makeForecast(
      { temperatureC: 30, humidity: 60, precipitationProbability: 0 },
      { maxTemperatureC: 30, minTemperatureC: 25, precipitationProbability: 0 },
    );

    const suggestion = generateOutfitSuggestion(forecast);
    expect(suggestion.items.some((i) => i.reasonCode === 'warm')).toBe(true);
    expect(suggestion.items.some((i) => i.reasonCode === 'fallback')).toBe(false);
  });

  it('warm 規則的邊界：26 度不觸發、30 度觸發、超過 30 度改由 hot 規則接手', () => {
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

  it('輸出的 cityId 與輸入 forecast 一致', () => {
    const forecast = makeForecast({ temperatureC: 22 });
    const suggestion = generateOutfitSuggestion(forecast);
    expect(suggestion.cityId).toBe(forecast.cityId);
  });
});
