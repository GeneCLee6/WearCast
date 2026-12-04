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

describe('OutfitSuggestionCard with a desktop item limit', () => {
  const suggestion = {
    items: [
      { reasonCode: 'a', icon: 'umbrella', text: 'Take an umbrella' },
      { reasonCode: 'b', icon: 'sunscreen', text: 'Wear sunscreen' },
      { reasonCode: 'c', icon: 'jacket', text: 'Bring a jacket' },
    ],
  } as unknown as Parameters<typeof OutfitSuggestionCard>[0]['suggestion'];

  it('shows the top items and a "+N more" control that opens every item in a dialog', async () => {
    const { default: userEvent } = await import('@testing-library/user-event');
    const user = userEvent.setup();
    render(<OutfitSuggestionCard suggestion={suggestion} maxItems={1} />);

    expect(screen.getByText('Take an umbrella')).toBeInTheDocument();
    expect(screen.queryByText('Bring a jacket')).not.toBeInTheDocument();

    const more = screen.getByRole('button', { name: strings.outfit.moreLabel(2) });
    await user.click(more);
    const dialog = screen.getByRole('dialog', { name: strings.outfit.title });
    expect(dialog).toHaveTextContent('Bring a jacket');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(more).toHaveFocus();
  });

  it('shows no control when everything fits', () => {
    render(<OutfitSuggestionCard suggestion={suggestion} maxItems={3} />);
    expect(screen.queryByRole('button', { name: /more/ })).not.toBeInTheDocument();
  });
});
