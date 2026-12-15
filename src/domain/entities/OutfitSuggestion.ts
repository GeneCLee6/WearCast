/**
 * OutfitSuggestion: the output type of the outfit advice generator.
 */

/** The icon key for an advice item. Presentation resolves it to an actual icon (DESIGN.md 4). */
export type OutfitIconKey =
  | 'jacket'
  | 'heavy-coat'
  | 'windbreaker'
  | 'scarf'
  | 't-shirt'
  | 'umbrella'
  | 'sunglasses'
  | 'sunscreen'
  | 'water'
  | 'breathable'
  | 'layers'
  | 'default';

export interface OutfitAdviceItem {
  icon: OutfitIconKey;
  /** The advice shown to the user, e.g. "bring a light jacket for the evening" */
  text: string;
  /**
   * The id of the rule that produced this item, for debugging and future features - showing "why
   * am I being told this" in the UI, for example. This is the reason field described for
   * OutfitSuggestion in ARCHITECTURE.md.
   */
  reasonCode: string;
  /**
   * The number quoted in `text`, when there is one (the rain chance, the day-night swing), so a
   * translation in Presentation can quote it too without parsing the English copy.
   */
  value?: number;
}

export interface OutfitSuggestion {
  cityId: string;
  items: OutfitAdviceItem[];
  /** When the advice was generated, so it can be lined up with the weather data's freshness */
  generatedAt: number;
}
