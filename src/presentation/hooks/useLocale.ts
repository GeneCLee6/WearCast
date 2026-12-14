import { create } from 'zustand';
import { STORAGE_KEYS } from '../../shared/constants';
import { detectLocale, isLocale, type Locale } from '../../shared/locale';
import { dictionaries, type Strings } from '../strings';

/**
 * useLocale: the UI language preference.
 *
 * The first visit follows the browser's preferred language: Chinese (any variant) gets Traditional
 * Chinese, anything else English. The header switch flips between the two, and that choice is
 * persisted to localStorage like the theme and the temperature unit - a saved choice always wins
 * over detection. `?lang=en` or `?lang=zh-TW` in the address forces that language and saves it
 * as the choice, so a portfolio link can open the English (or Chinese) version directly.
 *
 * <html lang> and the document title follow the choice, so screen readers pronounce the Chinese
 * copy correctly and the browser tab matches the page.
 */

function readStoredLocale(): Locale {
  try {
    const forced = new URLSearchParams(window.location.search).get('lang');
    if (isLocale(forced)) {
      window.localStorage.setItem(STORAGE_KEYS.locale, forced);
      return forced;
    }
  } catch {
    // No usable URL or storage: fall through to the stored choice and detection
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.locale);
    if (isLocale(raw)) return raw;
  } catch {
    // Ignore an unavailable localStorage (private browsing, for instance) and detect instead
  }
  if (typeof navigator === 'undefined') return detectLocale(undefined);
  return detectLocale(navigator.languages?.length ? navigator.languages : [navigator.language]);
}

function applyToDocument(locale: Locale): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = locale;
  document.title = dictionaries[locale].app.documentTitle;
}

interface LocaleState {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
}

export const useLocale = create<LocaleState>((set, get) => {
  const initial = readStoredLocale();
  applyToDocument(initial);
  return {
    locale: initial,
    setLocale: (locale) => {
      set({ locale });
      applyToDocument(locale);
      try {
        window.localStorage.setItem(STORAGE_KEYS.locale, locale);
      } catch {
        // Ignore write failures; the only consequence is that the choice lasts this session
      }
    },
    toggleLocale: () => get().setLocale(get().locale === 'en' ? 'zh-TW' : 'en'),
  };
});

/** The dictionary for the active language. Every component reads its copy through this. */
export function useStrings(): Strings {
  return dictionaries[useLocale((s) => s.locale)];
}
