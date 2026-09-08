import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ForecastList } from '../../src/presentation/components/ForecastList';
import type { DailyForecast } from '../../src/domain/entities/WeatherForecast';

const days: DailyForecast[] = [
  {
    date: '2026-09-08',
    maxTemperatureC: 31.4,
    minTemperatureC: 24.6,
    condition: 'clear-day',
    conditionText: '晴朗',
    precipitationProbability: 10,
  },
  {
    date: '2026-09-09',
    maxTemperatureC: 27.2,
    minTemperatureC: 22.1,
    condition: 'heavy-rain',
    conditionText: '大雨',
    // 供應商沒有降雨機率時應為 undefined，UI 需優雅略過而非顯示 undefined%
    precipitationProbability: undefined,
  },
];

describe('ForecastList', () => {
  it('沒有預報資料時顯示空狀態', () => {
    render(<ForecastList daily={[]} />);
    expect(screen.getByText('目前沒有多日預報資料')).toBeInTheDocument();
  });

  it('渲染每日最高/最低溫與月日', () => {
    const { container } = render(<ForecastList daily={days} />);

    expect(screen.getByText('9/8')).toBeInTheDocument();
    expect(screen.getByText('9/9')).toBeInTheDocument();

    const temps = [...container.querySelectorAll('.forecast-list__temps')].map((el) => el.textContent);
    expect(temps).toEqual(['31°C / 25°C', '27°C / 22°C']);
  });

  it('只在有降雨機率時顯示降雨欄位（undefined 不可顯示成 undefined%）', () => {
    render(<ForecastList daily={days} />);

    expect(screen.getByText('💧 10%')).toBeInTheDocument();
    expect(screen.queryByText(/undefined/)).not.toBeInTheDocument();
  });
});
