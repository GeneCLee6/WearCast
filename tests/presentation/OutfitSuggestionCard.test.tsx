import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { OutfitSuggestionCard } from '../../src/presentation/components/OutfitSuggestionCard';
import { generateOutfitSuggestion } from '../../src/domain/usecases/GenerateOutfitSuggestion';
import { createMockWeatherApiClient } from '../../src/data/adapters/MockWeatherApiClient';
import { DEFAULT_FAVORITE_CITIES } from '../../src/shared/constants';
import { strings } from '../../src/presentation/strings';

/**
 * Component tests for OutfitSuggestionCard: that advice computed in the Domain renders correctly.
 * The component holds no logic of its own (SRP), so these cover rendering rather than rule
 * correctness - the rules themselves are covered under tests/domain/.
 */
describe('OutfitSuggestionCard', () => {
  it('shows skeletons while loading, with neither the advice list nor the empty state', () => {
    const { container } = render(<OutfitSuggestionCard suggestion={null} loading />);

    expect(container.querySelectorAll('.outfit__item--skeleton').length).toBeGreaterThan(0);
    // Loading must not render the "no advice" empty state, or the card flashes a false message
    expect(screen.queryByText(strings.outfit.empty)).not.toBeInTheDocument();
  });

  it('shows the empty state when there is no advice, rather than blank or a crash', () => {
    render(<OutfitSuggestionCard suggestion={null} />);
    expect(screen.getByText(strings.outfit.empty)).toBeInTheDocument();
  });

  it('renders every item the Domain produced', async () => {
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
