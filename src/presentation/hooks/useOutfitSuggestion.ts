import { useWeatherStore } from '../../application/stores/useWeatherStore';

/**
 * useOutfitSuggestion: gives Presentation components easy access to already-computed outfit advice,
 * so no component re-runs GenerateOutfitSuggestion or handles business logic itself
 * (SRP, RULES.md 1.1).
 */
export function useOutfitSuggestion(cityId: string) {
  const entry = useWeatherStore((state) => state.getEntry(cityId));
  return entry.outfitSuggestion;
}
