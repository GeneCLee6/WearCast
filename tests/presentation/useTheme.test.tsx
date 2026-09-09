import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useTheme } from '../../src/presentation/hooks/useTheme';
import { STORAGE_KEYS } from '../../src/shared/constants';

/** A controllable matchMedia for jsdom, so the system preference can be simulated (DESIGN.md 5) */
function mockPrefersDark(matches: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
      onchange: null,
    })),
  );
}

describe('useTheme', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  it('follows the system setting by default', () => {
    mockPrefersDark(true);
    const { result } = renderHook(() => useTheme());

    expect(result.current.preference).toBe('system');
    expect(result.current.effectiveTheme).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('a manual choice overrides the system setting and writes data-theme', () => {
    mockPrefersDark(true);
    const { result } = renderHook(() => useTheme());

    act(() => result.current.setThemePreference('light'));

    expect(result.current.effectiveTheme).toBe('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('persists the preference to localStorage and restores it on remount', () => {
    mockPrefersDark(false);
    const first = renderHook(() => useTheme());
    act(() => first.result.current.setThemePreference('dark'));
    expect(window.localStorage.getItem(STORAGE_KEYS.themePreference)).toBe('dark');

    const second = renderHook(() => useTheme());
    expect(second.result.current.preference).toBe('dark');
    expect(second.result.current.effectiveTheme).toBe('dark');
  });
});
