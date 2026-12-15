import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from '../../src/App';
import { useFavoriteCitiesStore } from '../../src/application/stores/useFavoriteCitiesStore';
import { useWeatherStore } from '../../src/application/stores/useWeatherStore';
import { useLocale as appLocale } from '../../src/presentation/hooks/useLocale';
import { DEFAULT_FAVORITE_CITIES, STORAGE_KEYS } from '../../src/shared/constants';

/**
 * The UI language: the browser's preferred language on first visit (Chinese -> Traditional
 * Chinese, anything else -> English), a visible switch in the header, and a persisted choice that
 * wins over detection and that <html lang> follows.
 * Each case re-imports the modules so the store reads localStorage afresh, as a page load would.
 */

async function freshLocaleStore() {
  vi.resetModules();
  return (await import('../../src/presentation/hooks/useLocale')).useLocale;
}

afterEach(() => {
  vi.restoreAllMocks();
  act(() => appLocale.getState().setLocale('en'));
});

describe('UI language', () => {
  it('starts in Traditional Chinese when the browser prefers any Chinese', async () => {
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['zh-CN', 'en']);
    const useLocale = await freshLocaleStore();
    expect(useLocale.getState().locale).toBe('zh-TW');
    expect(document.documentElement.lang).toBe('zh-TW');
  });

  it('starts in English for any other browser language', async () => {
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['ja-JP', 'zh-TW']);
    const useLocale = await freshLocaleStore();
    expect(useLocale.getState().locale).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('lets a saved choice win over detection', async () => {
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['zh-TW']);
    window.localStorage.setItem(STORAGE_KEYS.locale, 'en');
    const useLocale = await freshLocaleStore();
    expect(useLocale.getState().locale).toBe('en');
  });

  it('persists the choice and moves <html lang> with it', async () => {
    const useLocale = await freshLocaleStore();
    act(() => useLocale.getState().toggleLocale());
    expect(window.localStorage.getItem(STORAGE_KEYS.locale)).toBe('zh-TW');
    expect(document.documentElement.lang).toBe('zh-TW');

    const reloaded = await freshLocaleStore();
    expect(reloaded.getState().locale).toBe('zh-TW');
    act(() => reloaded.getState().setLocale('en'));
  });

  it('takes ?lang= from the address and saves it as the choice', async () => {
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-AU']);
    window.history.pushState({}, '', '/?lang=zh-TW');
    const useLocale = await freshLocaleStore();
    expect(useLocale.getState().locale).toBe('zh-TW');
    expect(window.localStorage.getItem(STORAGE_KEYS.locale)).toBe('zh-TW');

    window.history.pushState({}, '', '/?lang=en');
    expect((await freshLocaleStore()).getState().locale).toBe('en');
    window.history.pushState({}, '', '/');
  });

  it('ignores a corrupted stored value', async () => {
    window.localStorage.setItem(STORAGE_KEYS.locale, 'klingon');
    const useLocale = await freshLocaleStore();
    expect(useLocale.getState().locale).toBe('en');
  });

  it('switches the whole header from the visible toggle', async () => {
    useFavoriteCitiesStore.setState({ cities: DEFAULT_FAVORITE_CITIES });
    useWeatherStore.setState({ entries: {}, fetchWeather: async () => {} });
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );
    expect(screen.getByText('Weather, translated into what to wear')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /Switch to Traditional Chinese/ }));
    expect(screen.getByText('把天氣翻譯成今天該穿什麼')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '已存城市' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /Switch to English/ }));
    expect(screen.getByText('Weather, translated into what to wear')).toBeInTheDocument();
  });
});
