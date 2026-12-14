import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  dictionaries,
  TRANSLATED_ADVICE_CODES,
  TRANSLATED_CONDITION_TEXTS,
} from '../../src/presentation/strings';
import { LOCALES } from '../../src/shared/locale';

/**
 * The two UI dictionaries must stay in step. The `Strings` type already makes a missing key a
 * compile error; these tests catch the same drift at runtime and check that copy coming from other
 * layers (outfit advice, vendor condition text) has a Chinese translation for every case.
 */

/** Every leaf path in a dictionary, e.g. "app.title" or "chat.examples" */
function keyPaths(value: unknown, prefix = ''): string[] {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return [prefix];
  return Object.entries(value as Record<string, unknown>)
    .flatMap(([key, child]) => keyPaths(child, prefix ? `${prefix}.${key}` : key))
    .sort();
}

/** Leaf values whose kinds must match across languages (string vs function vs array) */
function leafKinds(value: unknown, prefix = ''): Record<string, string> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return { [prefix]: Array.isArray(value) ? `array:${value.length}` : typeof value };
  }
  return Object.assign(
    {},
    ...Object.entries(value as Record<string, unknown>).map(([key, child]) =>
      leafKinds(child, prefix ? `${prefix}.${key}` : key),
    ),
  );
}

const source = (path: string) => readFileSync(resolve(__dirname, '../../', path), 'utf8');

describe('UI dictionaries', () => {
  it('ships English and Traditional Chinese', () => {
    expect(Object.keys(dictionaries).sort()).toEqual([...LOCALES].sort());
  });

  it('have identical keys in every language', () => {
    expect(keyPaths(dictionaries['zh-TW'])).toEqual(keyPaths(dictionaries.en));
  });

  it('have the same kind of value under every key', () => {
    expect(leafKinds(dictionaries['zh-TW'])).toEqual(leafKinds(dictionaries.en));
  });

  it('have no empty strings', () => {
    for (const dictionary of Object.values(dictionaries)) {
      for (const [path, kind] of Object.entries(leafKinds(dictionary))) {
        if (kind !== 'string') continue;
        const value = path.split('.').reduce<unknown>((node, key) => (node as Record<string, unknown>)[key], dictionary);
        expect(value, path).not.toBe('');
      }
    }
  });

  it('translates every outfit rule the Domain can produce', () => {
    const codes = [...source('src/domain/usecases/GenerateOutfitSuggestion.ts').matchAll(/reasonCode: '([^']+)'/g)].map(
      (match) => match[1],
    );
    expect(codes.length).toBeGreaterThan(10);
    expect([...TRANSLATED_ADVICE_CODES].sort()).toEqual([...new Set(codes)].sort());
  });

  it('translates every condition text Open-Meteo can send', () => {
    const texts = [...source('src/data/adapters/OpenMeteoAdapter.ts').matchAll(/^\s+\d+: '([^']+)',$/gm)].map(
      (match) => match[1],
    );
    expect(texts.length).toBeGreaterThan(20);
    expect([...TRANSLATED_CONDITION_TEXTS].sort()).toEqual([...texts].sort());
  });

  it('quotes the rule value in Chinese advice and never falls back to English for known rules', () => {
    const zh = dictionaries['zh-TW'].translate;
    expect(zh.advice({ icon: 'umbrella', text: '70% chance of rain — take an umbrella', reasonCode: 'high-rain-probability', value: 70 })).toBe(
      '降雨機率 70%，記得帶傘',
    );
    expect(zh.conditionText('Some free text from another vendor', 'cloudy')).toBe('多雲');
    expect(zh.errorDetail('Could not reach the weather service.', '無法載入預報。')).toBe('無法載入預報。');
  });
});

describe('detectLocale', () => {
  it('maps every Chinese variant to Traditional Chinese and everything else to English', async () => {
    const { detectLocale } = await import('../../src/shared/locale');
    for (const tag of ['zh', 'zh-TW', 'zh-HK', 'zh-Hant', 'zh-Hant-TW', 'zh-CN', 'ZH-tw']) {
      expect(detectLocale([tag]), tag).toBe('zh-TW');
    }
    for (const tag of ['en-AU', 'en', 'ja', 'fr-FR', 'zhx']) {
      expect(detectLocale([tag]), tag).toBe('en');
    }
    expect(detectLocale([])).toBe('en');
    expect(detectLocale(undefined)).toBe('en');
  });
});
