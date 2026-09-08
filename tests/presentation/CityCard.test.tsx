import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CityCard } from '../../src/presentation/components/CityCard';
import type { WeatherEntry } from '../../src/application/stores/useWeatherStore';
import type { WeatherForecast } from '../../src/domain/entities/WeatherForecast';
import { DEFAULT_FAVORITE_CITIES } from '../../src/shared/constants';

const city = DEFAULT_FAVORITE_CITIES[0];

function makeForecast(overrides: Partial<WeatherForecast['current']> = {}): WeatherForecast {
  return {
    cityId: city.id,
    current: {
      observedAt: 0,
      temperatureC: 18.4,
      condition: 'clear-day',
      conditionText: '晴朗',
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
  it('顯示城市中英文名稱與四捨五入後的溫度', () => {
    render(
      <CityCard city={city} entry={makeEntry()} effectiveTheme="light" onSelect={vi.fn()} onRemove={vi.fn()} canRemove />,
    );

    expect(screen.getByText('新竹')).toBeInTheDocument();
    expect(screen.getByText('Hsinchu')).toBeInTheDocument();
    expect(screen.getByText('18°C')).toBeInTheDocument();
  });

  it('載入中/錯誤/降級狀態各自顯示對應提示，不會白畫面', () => {
    const { rerender } = render(
      <CityCard
        city={city}
        entry={makeEntry({ status: 'loading', forecast: null })}
        effectiveTheme="light"
        onSelect={vi.fn()}
        onRemove={vi.fn()}
        canRemove
      />,
    );
    expect(screen.getByText('載入中…')).toBeInTheDocument();

    rerender(
      <CityCard
        city={city}
        entry={makeEntry({ status: 'error', forecast: null, error: 'API 掛了' })}
        effectiveTheme="light"
        onSelect={vi.fn()}
        onRemove={vi.fn()}
        canRemove
      />,
    );
    expect(screen.getByText(/無法取得天氣資料：API 掛了/)).toBeInTheDocument();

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
    expect(screen.getByText('資料可能非最新')).toBeInTheDocument();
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

    await userEvent.click(screen.getByRole('button', { name: '查看 新竹 詳細預報' }));
    expect(onSelect).toHaveBeenCalledWith(city.id);

    await userEvent.click(screen.getByRole('button', { name: '刪除 新竹' }));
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
    expect(screen.queryByRole('button', { name: '刪除 新竹' })).not.toBeInTheDocument();
  });
});
