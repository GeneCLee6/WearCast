import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ForecastList } from '../../src/presentation/components/ForecastList';
import type { DailyForecast } from '../../src/domain/entities/WeatherForecast';
import { strings } from '../../src/presentation/strings';

const days: DailyForecast[] = [
  {
    date: '2026-09-08',
    maxTemperatureC: 31.4,
    minTemperatureC: 24.6,
    condition: 'clear-day',
    conditionText: 'Clear',
    precipitationProbability: 10,
  },
  {
    date: '2026-09-09',
    maxTemperatureC: 27.2,
    minTemperatureC: 22.1,
    condition: 'heavy-rain',
    conditionText: 'Heavy rain',
    // 供應商沒有降雨機率時應為 undefined，UI 需優雅略過而非顯示 undefined%
    precipitationProbability: undefined,
  },
];

describe('ForecastList', () => {
  it('沒有預報資料時顯示空狀態', () => {
    render(<ForecastList daily={[]} />);
    expect(screen.getByText(strings.forecast.empty)).toBeInTheDocument();
  });

  it('渲染每日日期與最高/最低溫（英文日期格式）', () => {
    const { container } = render(<ForecastList daily={days} />);

    expect(screen.getByText('8 Sep')).toBeInTheDocument();
    expect(screen.getByText('9 Sep')).toBeInTheDocument();

    const mins = [...container.querySelectorAll('.forecast__temp--min')].map((el) => el.textContent);
    const maxes = [...container.querySelectorAll('.forecast__temp--max')].map((el) => el.textContent);
    expect(mins).toEqual(['25°C', '22°C']);
    expect(maxes).toEqual(['31°C', '27°C']);
  });

  it('每一列都有溫度範圍條，且刻度相對於整週（列與列之間可比較）', () => {
    const { container } = render(<ForecastList daily={days} />);

    const rows = container.querySelectorAll('.forecast__row');
    expect(rows).toHaveLength(2);

    const bars = container.querySelectorAll('.forecast__bar');
    expect(bars).toHaveLength(2);

    // 整週最低 22.1、最高 31.4。第二列的最低溫就是整週最低，因此起點應貼齊 0%
    expect((bars[1] as HTMLElement).style.marginInlineStart).toBe('0%');
    // 第一列最低溫較高，起點必須往右偏移
    expect(parseFloat((bars[0] as HTMLElement).style.marginInlineStart)).toBeGreaterThan(0);

    // 範圍條要有無障礙標籤，螢幕閱讀器才讀得到溫度區間
    expect(screen.getByRole('img', { name: '25°C to 31°C' })).toBeInTheDocument();
  });

  it('只在有降雨機率時顯示降雨欄位（undefined 不可顯示成 undefined%）', () => {
    render(<ForecastList daily={days} />);

    expect(screen.getByText('10%')).toBeInTheDocument();
    expect(screen.queryByText(/undefined/)).not.toBeInTheDocument();
  });
});
