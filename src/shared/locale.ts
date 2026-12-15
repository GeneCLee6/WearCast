/**
 * The UI languages WearCast ships. On first visit the browser's preferred language decides: any
 * Chinese variant (zh, zh-TW, zh-HK, zh-Hant, zh-CN...) gets Traditional Chinese, everything else
 * English. A choice made with the header switch wins over detection from then on (persisted by
 * presentation/hooks/useLocale.ts).
 *
 * Lives in shared/ because the date formatters here need it as well as Presentation.
 */
export type Locale = 'en' | 'zh-TW';

export const LOCALES: readonly Locale[] = ['en', 'zh-TW'];

export const DEFAULT_LOCALE: Locale = 'en';

export function isLocale(value: unknown): value is Locale {
  return value === 'en' || value === 'zh-TW';
}

/** The first-visit language for a browser's preference list (navigator.languages) */
export function detectLocale(preferred: readonly string[] | undefined): Locale {
  const first = preferred?.find((tag) => tag.trim() !== '');
  return first && /^zh(-|$)/i.test(first.trim()) ? 'zh-TW' : DEFAULT_LOCALE;
}
