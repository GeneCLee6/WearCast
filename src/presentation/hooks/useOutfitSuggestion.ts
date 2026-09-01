import { useWeatherStore } from '../../application/stores/useWeatherStore';

/**
 * useOutfitSuggestion：讓 Presentation 層元件方便讀取「已經算好」的穿搭建議，
 * 不在元件內重新呼叫 GenerateOutfitSuggestion 或碰任何業務邏輯（SRP，見 RULES.md 1.1）。
 */
export function useOutfitSuggestion(cityId: string) {
  const entry = useWeatherStore((state) => state.getEntry(cityId));
  return entry.outfitSuggestion;
}
