import {
  Droplets,
  Glasses,
  Layers,
  Shirt,
  Sparkles,
  Sun,
  ThermometerSnowflake,
  Umbrella,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import type { OutfitSuggestion, OutfitAdviceItem } from '../../domain/entities/OutfitSuggestion';
import { Dialog } from './Dialog';
import { OUTFIT_ICON, type OutfitLucideIcon } from '../weatherVisuals';
import { useStrings } from '../hooks/useLocale';

interface OutfitSuggestionCardProps {
  suggestion: OutfitSuggestion | null;
  loading?: boolean;
  /**
   * The most items to show in the card. Extra advice sits behind a "+N more" control that opens the
   * full list in a dialog, so the card never needs to scroll on the fixed-height desktop shell.
   * Omitted on phones, where the page scrolls and every item is shown.
   */
  maxItems?: number;
}

/** Icon name to lucide component. Kept here so weatherVisuals.ts can stay a pure data module with
    no React import. */
const LUCIDE_BY_NAME: Record<OutfitLucideIcon, LucideIcon> = {
  shirt: Shirt,
  umbrella: Umbrella,
  wind: Wind,
  sun: Sun,
  droplets: Droplets,
  glasses: Glasses,
  layers: Layers,
  'thermometer-snowflake': ThermometerSnowflake,
  sparkles: Sparkles,
};

/**
 * OutfitSuggestionCard: renders an already-computed OutfitSuggestion. It contains no logic of the
 * form "if the temperature is below 10, show a coat" (SRP, RULES.md 1.1).
 * Visually separated from the weather data (DESIGN.md 3.3).
 */
function OutfitList({ items }: { items: readonly OutfitAdviceItem[] }) {
  const strings = useStrings();
  return (
    <ul className="outfit__list">
      {items.map((item) => {
        const Icon = LUCIDE_BY_NAME[OUTFIT_ICON[item.icon]];
        return (
          <li key={item.reasonCode} className="outfit__item">
            <span className="outfit__icon">
              <Icon size={18} aria-hidden="true" />
            </span>
            <span className="outfit__text">{strings.translate.advice(item)}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function OutfitSuggestionCard({ suggestion, loading, maxItems }: OutfitSuggestionCardProps) {
  const strings = useStrings();
  const [showAll, setShowAll] = useState(false);
  const items = suggestion?.items ?? [];
  const limit = maxItems ?? items.length;
  const hiddenCount = Math.max(items.length - limit, 0);

  return (
    <section className="card outfit">
      <div className="card__title-row">
        <h3 className="card__title">{strings.outfit.title}</h3>
        {!loading && hiddenCount > 0 && (
          <button
            type="button"
            className="card__more"
            onClick={() => setShowAll(true)}
            aria-haspopup="dialog"
            aria-label={strings.outfit.moreLabel(hiddenCount)}
          >
            {strings.outfit.more(hiddenCount)}
          </button>
        )}
      </div>

      {loading && (
        <ul className="outfit__list" aria-hidden="true">
          {[0, 1, 2].map((index) => (
            <li key={index} className="outfit__item outfit__item--skeleton">
              <span className="skeleton skeleton--icon" />
              <span className="skeleton skeleton--line" />
            </li>
          ))}
        </ul>
      )}

      {!loading && !suggestion && <p className="card__empty">{strings.outfit.empty}</p>}

      {!loading && suggestion && <OutfitList items={items.slice(0, limit)} />}

      {showAll && (
        <Dialog title={strings.outfit.title} onClose={() => setShowAll(false)}>
          <OutfitList items={items} />
        </Dialog>
      )}
    </section>
  );
}
