import { describe, expect, it } from 'vitest';
import { generateOutfitSuggestion } from '../../src/domain/usecases/GenerateOutfitSuggestion';
import type { CurrentWeather, DailyForecast, WeatherForecast } from '../../src/domain/entities/WeatherForecast';

/**
 * v1.1 新增的穿搭規則測試（PRD.md 第 7 節：濕度、日夜溫差、紫外線的規則擴充）。
 * 這些規則是「新增」而非修改既有判斷式，因此獨立成一個測試檔，
 * 原本 GenerateOutfitSuggestion.test.ts 的既有案例維持不動（OCP，見 RULES.md 1.2）。
 */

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

function reasonCodes(forecast: WeatherForecast): string[] {
  return generateOutfitSuggestion(forecast).items.map((item) => item.reasonCode);
}

describe('generateOutfitSuggestion — 濕度規則（v1.1）', () => {
  it('低溫 + 濕度 85% 以上：提示濕冷，建議防風防水外套', () => {
    expect(reasonCodes(makeForecast({ temperatureC: 12, humidity: 90 }))).toContain('damp-cold');
  });

  it('濕度高但氣溫不低時，不觸發濕冷規則', () => {
    expect(reasonCodes(makeForecast({ temperatureC: 24, humidity: 90 }))).not.toContain('damp-cold');
  });

  it('濕度低於 30%：提示空氣乾燥要保濕', () => {
    expect(reasonCodes(makeForecast({ humidity: 22 }))).toContain('dry-air');
  });

  it('濕度剛好在 30% 邊界不觸發乾燥提示', () => {
    expect(reasonCodes(makeForecast({ humidity: 30 }))).not.toContain('dry-air');
  });

  it('供應商沒有濕度資料（undefined）時，濕度相關規則一律不觸發，不可用假資料頂替', () => {
    const codes = reasonCodes(makeForecast({ humidity: undefined, temperatureC: 12 }));
    expect(codes).not.toContain('damp-cold');
    expect(codes).not.toContain('dry-air');
  });
});

describe('generateOutfitSuggestion — 日夜溫差規則（v1.1）', () => {
  it('白天 30 度、夜裡 17 度：提醒晚上要多帶薄外套', () => {
    const codes = reasonCodes(makeForecast({ temperatureC: 29 }, { maxTemperatureC: 30, minTemperatureC: 17 }));
    expect(codes).toContain('warm-day-cool-night');
  });

  it('溫差超過 12 度：額外提醒備圍巾或針織外套，訊息帶出實際溫差', () => {
    const suggestion = generateOutfitSuggestion(
      makeForecast({ temperatureC: 20 }, { maxTemperatureC: 26, minTemperatureC: 12 }),
    );
    const item = suggestion.items.find((i) => i.reasonCode === 'extreme-day-night-diff');
    expect(item?.text).toContain('14°C');
  });

  it('溫差僅 4 度時，兩條新的溫差規則都不觸發', () => {
    const codes = reasonCodes(makeForecast({}, { maxTemperatureC: 24, minTemperatureC: 20 }));
    expect(codes).not.toContain('warm-day-cool-night');
    expect(codes).not.toContain('extreme-day-night-diff');
  });

  it('沒有當日最高/最低溫資料時不觸發溫差規則', () => {
    const forecast: WeatherForecast = { ...makeForecast({}), daily: [] };
    const codes = reasonCodes(forecast);
    expect(codes).not.toContain('warm-day-cool-night');
    expect(codes).not.toContain('extreme-day-night-diff');
  });
});

describe('generateOutfitSuggestion — 紫外線規則（v1.1）', () => {
  it('UV 4（中量級）：建議帽子或太陽眼鏡，但不觸發「偏高」規則', () => {
    const codes = reasonCodes(makeForecast({ uvIndex: 4 }));
    expect(codes).toContain('moderate-uv');
    expect(codes).not.toContain('high-uv');
  });

  it('UV 8（偏高）：觸發原有的防曬規則，不重複觸發中量級規則', () => {
    const codes = reasonCodes(makeForecast({ uvIndex: 8 }));
    expect(codes).toContain('high-uv');
    expect(codes).not.toContain('moderate-uv');
  });

  it('UV 11（極高）：額外提醒避開正午外出', () => {
    const codes = reasonCodes(makeForecast({ uvIndex: 11 }));
    expect(codes).toContain('extreme-uv');
    expect(codes).toContain('high-uv');
  });

  it('UV 2 或沒有 UV 資料時，紫外線規則都不觸發', () => {
    expect(reasonCodes(makeForecast({ uvIndex: 2 }))).not.toContain('moderate-uv');
    expect(reasonCodes(makeForecast({ uvIndex: undefined }))).not.toContain('moderate-uv');
  });
});

describe('generateOutfitSuggestion — 既有規則不受影響（回歸測試）', () => {
  it('新增規則後，原本「氣溫舒適、無雨微風」的情境仍只給日常穿著建議', () => {
    const codes = reasonCodes(makeForecast({ temperatureC: 23, humidity: 55, windSpeedMs: 2 }));
    expect(codes).toContain('comfortable');
  });

  it('所有規則都不成立時仍回傳一則保底建議，不會是空清單', () => {
    const suggestion = generateOutfitSuggestion(
      makeForecast({ temperatureC: 17, humidity: 50, windSpeedMs: 2 }, { maxTemperatureC: 19, minTemperatureC: 16 }),
    );
    expect(suggestion.items.length).toBeGreaterThan(0);
  });
});
