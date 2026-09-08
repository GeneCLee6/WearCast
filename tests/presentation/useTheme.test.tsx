import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useTheme } from '../../src/presentation/hooks/useTheme';
import { STORAGE_KEYS } from '../../src/shared/constants';

/** 讓 jsdom 的 matchMedia 可控，模擬系統偏好切換（DESIGN.md 第 5 節） */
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

  it('預設跟隨系統設定', () => {
    mockPrefersDark(true);
    const { result } = renderHook(() => useTheme());

    expect(result.current.preference).toBe('system');
    expect(result.current.effectiveTheme).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('手動切換會覆寫系統設定並寫入 data-theme', () => {
    mockPrefersDark(true);
    const { result } = renderHook(() => useTheme());

    act(() => result.current.setThemePreference('light'));

    expect(result.current.effectiveTheme).toBe('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('偏好設定持久化於 localStorage，重新掛載後仍保留', () => {
    mockPrefersDark(false);
    const first = renderHook(() => useTheme());
    act(() => first.result.current.setThemePreference('dark'));
    expect(window.localStorage.getItem(STORAGE_KEYS.themePreference)).toBe('dark');

    const second = renderHook(() => useTheme());
    expect(second.result.current.preference).toBe('dark');
    expect(second.result.current.effectiveTheme).toBe('dark');
  });
});
