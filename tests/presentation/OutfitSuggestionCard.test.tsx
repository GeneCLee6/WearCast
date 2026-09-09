import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { OutfitSuggestionCard } from '../../src/presentation/components/OutfitSuggestionCard';
import { generateOutfitSuggestion } from '../../src/domain/usecases/GenerateOutfitSuggestion';
import { createMockWeatherApiClient } from '../../src/data/adapters/MockWeatherApiClient';
import { DEFAULT_FAVORITE_CITIES } from '../../src/shared/constants';
import { strings } from '../../src/presentation/strings';

/**
 * OutfitSuggestionCard 的元件測試：驗證「Domain 算出來的建議」能正確被畫出來。
 * 元件本身不含任何判斷邏輯（SRP），因此測試重點在渲染而非規則正確性（規則正確性由 tests/domain/ 覆蓋）。
 */
describe('OutfitSuggestionCard', () => {
  it('載入中時顯示 skeleton 佔位，不顯示建議清單也不顯示空狀態', () => {
    const { container } = render(<OutfitSuggestionCard suggestion={null} loading />);

    expect(container.querySelectorAll('.outfit__item--skeleton').length).toBeGreaterThan(0);
    // 載入中不可誤顯示「沒有建議」的空狀態，否則畫面會閃一下錯誤訊息
    expect(screen.queryByText(strings.outfit.empty)).not.toBeInTheDocument();
  });

  it('沒有建議資料時顯示空狀態，而非空白或崩潰', () => {
    render(<OutfitSuggestionCard suggestion={null} />);
    expect(screen.getByText(strings.outfit.empty)).toBeInTheDocument();
  });

  it('把 Domain 產生的每一條建議都渲染出來', async () => {
    const forecast = await createMockWeatherApiClient(() => 0).getCurrentAndForecast(DEFAULT_FAVORITE_CITIES[0], 3);
    const suggestion = generateOutfitSuggestion(forecast);

    render(<OutfitSuggestionCard suggestion={suggestion} />);

    expect(screen.getByText(strings.outfit.title)).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(suggestion.items.length);
    for (const item of suggestion.items) {
      expect(screen.getByText(item.text)).toBeInTheDocument();
    }
  });
});
