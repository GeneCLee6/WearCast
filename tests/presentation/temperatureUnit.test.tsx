import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from '@testing-library/react';
import { render, screen } from '@testing-library/react';
import { useTemperatureUnit } from '../../src/presentation/hooks/useTemperatureUnit';
import { CityCard } from '../../src/presentation/components/CityCard';
import { ForecastList } from '../../src/presentation/components/ForecastList';
import { STORAGE_KEYS } from '../../src/shared/constants';
import { DEFAULT_FAVORITE_CITIES } from '../../src/shared/constants';
import type { WeatherEntry } from '../../src/application/stores/useWeatherStore';

/**
 * 攝氏/華氏切換（PRD.md 3.5、第 7 節 v1.2）。
 * 重點：Domain 一律以攝氏保存，只有畫面呈現時才換算，且偏好會像深色模式一樣被持久化。
 */

const city = DEFAULT_FAVORITE_CITIES[0];

const entry: WeatherEntry = {
  status: 'success',
  forecast: {
    cityId: city.id,
    current: { observedAt: 0, temperatureC: 20, condition: 'clear-day', conditionText: '晴朗', isDaytime: true },
    daily: [],
    fetchedAt: 0,
    isStale: false,
  },
  outfitSuggestion: null,
  error: null,
};

describe('溫度單位切換', () => {
  beforeEach(() => {
    window.localStorage.clear();
    act(() => useTemperatureUnit.getState().setUnit('C'));
  });

  it('預設為攝氏', () => {
    render(
      <CityCard city={city} entry={entry} effectiveTheme="light" onSelect={vi.fn()} onRemove={vi.fn()} canRemove />,
    );
    expect(screen.getByText('20°C')).toBeInTheDocument();
  });

  it('切換到華氏後，城市卡片顯示換算後的溫度', () => {
    render(
      <CityCard city={city} entry={entry} effectiveTheme="light" onSelect={vi.fn()} onRemove={vi.fn()} canRemove />,
    );

    act(() => useTemperatureUnit.getState().toggleUnit());

    expect(screen.getByText('68°F')).toBeInTheDocument(); // 20°C = 68°F
  });

  it('多日預報列表也跟著切換單位', () => {
    act(() => useTemperatureUnit.getState().setUnit('F'));

    const { container } = render(
      <ForecastList
        daily={[
          {
            date: '2026-09-08',
            maxTemperatureC: 30,
            minTemperatureC: 10,
            condition: 'clear-day',
            conditionText: 'Clear',
          },
        ]}
      />,
    );

    // 改版後每日預報是「最低 ─ 溫度條 ─ 最高」的一列，不再是單一的 temps 節點
    expect(container.querySelector('.forecast__temp--min')?.textContent).toBe('50°F'); // 10°C
    expect(container.querySelector('.forecast__temp--max')?.textContent).toBe('86°F'); // 30°C
  });

  it('偏好會寫入 localStorage（與深色模式一致的持久化方式）', () => {
    act(() => useTemperatureUnit.getState().setUnit('F'));
    expect(window.localStorage.getItem(STORAGE_KEYS.temperatureUnit)).toBe('F');

    act(() => useTemperatureUnit.getState().toggleUnit());
    expect(window.localStorage.getItem(STORAGE_KEYS.temperatureUnit)).toBe('C');
  });
});
