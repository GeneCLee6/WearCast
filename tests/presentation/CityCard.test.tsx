import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CityCard } from '../../src/presentation/components/CityCard';
import type { WeatherEntry } from '../../src/application/stores/useWeatherStore';
import type { WeatherForecast } from '../../src/domain/entities/WeatherForecast';
import { DEFAULT_FAVORITE_CITIES } from '../../src/shared/constants';
import { strings } from '../../src/presentation/strings';

const city = DEFAULT_FAVORITE_CITIES[0];

function makeForecast(overrides: Partial<WeatherForecast['current']> = {}): WeatherForecast {
  return {
    cityId: city.id,
    current: {
      observedAt: 0,
      temperatureC: 18.4,
      condition: 'clear-day',
      conditionText: 'Clear',
      isDaytime: true,
      ...overrides,
    },
    daily: [],
    fetchedAt: 0,
    isStale: false,
  };
}

function makeEntry(overrides: Partial<WeatherEntry> = {}): WeatherEntry {
  return { status: 'success', forecast: makeForecast(), outfitSuggestion: null, error: null, ...overrides };
}

describe('CityCard', () => {
  it('顯示城市英文名稱、國家與四捨五入後的溫度（UI 為全英文）', () => {
    render(
      <CityCard city={city} entry={makeEntry()} effectiveTheme="light" onSelect={vi.fn()} onRemove={vi.fn()} canRemove />,
    );

    expect(screen.getByText('Hsinchu')).toBeInTheDocument();
    expect(screen.getByText('Taiwan')).toBeInTheDocument();
    expect(screen.getByText('18°C')).toBeInTheDocument();
    // UI 全英文後，卡片不應再出現中文名稱
    expect(screen.queryByText('新竹')).not.toBeInTheDocument();
  });

  it('載入中/錯誤/降級狀態各自顯示對應提示，不會白畫面', () => {
    const { container, rerender } = render(
      <CityCard
        city={city}
        entry={makeEntry({ status: 'loading', forecast: null })}
        effectiveTheme="light"
        onSelect={vi.fn()}
        onRemove={vi.fn()}
        canRemove
      />,
    );
    // 載入中改用 skeleton 佔位（而非「載入中…」文字），避免版面在資料到達時跳動
    expect(container.querySelectorAll('.skeleton').length).toBeGreaterThan(0);

    rerender(
      <CityCard
        city={city}
        entry={makeEntry({ status: 'error', forecast: null, error: 'API down' })}
        effectiveTheme="light"
        onSelect={vi.fn()}
        onRemove={vi.fn()}
        canRemove
      />,
    );
    expect(screen.getByText(strings.detail.error)).toBeInTheDocument();

    rerender(
      <CityCard
        city={city}
        entry={makeEntry({ status: 'stale' })}
        effectiveTheme="light"
        onSelect={vi.fn()}
        onRemove={vi.fn()}
        canRemove
      />,
    );
    expect(screen.getByText(strings.detail.stale)).toBeInTheDocument();
  });

  it('Dark Mode 下一律套用夜間漸層，不因天氣狀況混用其他漸層（DESIGN.md 第 5 節）', () => {
    const { container } = render(
      <CityCard city={city} entry={makeEntry()} effectiveTheme="dark" onSelect={vi.fn()} onRemove={vi.fn()} canRemove />,
    );
    expect(container.querySelector('.city-card')).toHaveClass('gradient-night');
  });

  it('Light Mode 下依天氣狀況套用漸層', () => {
    const entry = makeEntry({ forecast: makeForecast({ condition: 'heavy-rain' }) });
    const { container } = render(
      <CityCard city={city} entry={entry} effectiveTheme="light" onSelect={vi.fn()} onRemove={vi.fn()} canRemove />,
    );
    expect(container.querySelector('.city-card')).toHaveClass('gradient-rain');
  });

  it('點擊卡片主體會帶出城市 id，點擊刪除會呼叫 onRemove', async () => {
    const onSelect = vi.fn();
    const onRemove = vi.fn();
    render(
      <CityCard city={city} entry={makeEntry()} effectiveTheme="light" onSelect={onSelect} onRemove={onRemove} canRemove />,
    );

    await userEvent.click(screen.getByRole('button', { name: strings.cityList.viewCityLabel(city.nameEn) }));
    expect(onSelect).toHaveBeenCalledWith(city.id);

    await userEvent.click(screen.getByRole('button', { name: strings.cityList.removeCityLabel(city.nameEn) }));
    expect(onRemove).toHaveBeenCalledWith(city.id);
  });

  it('canRemove 為 false 時不顯示刪除按鈕（清單需保留至少 1 個城市）', () => {
    render(
      <CityCard
        city={city}
        entry={makeEntry()}
        effectiveTheme="light"
        onSelect={vi.fn()}
        onRemove={vi.fn()}
        canRemove={false}
      />,
    );
    expect(
      screen.queryByRole('button', { name: strings.cityList.removeCityLabel(city.nameEn) }),
    ).not.toBeInTheDocument();
  });
});
