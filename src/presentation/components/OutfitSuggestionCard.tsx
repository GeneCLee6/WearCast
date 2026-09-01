import type { OutfitSuggestion } from '../../domain/entities/OutfitSuggestion';
import { OUTFIT_ICON_EMOJI } from '../weatherVisuals';

interface OutfitSuggestionCardProps {
  suggestion: OutfitSuggestion | null;
  loading?: boolean;
}

/**
 * OutfitSuggestionCard：穿搭建議卡片。只負責把已經算好的 OutfitSuggestion 畫出來，
 * 不在元件裡寫「如果溫度 < 10 就顯示外套」這種判斷邏輯（SRP，見 RULES.md 1.1）。
 * 視覺上與天氣資料明確分隔（DESIGN.md 3.3）。
 */
export function OutfitSuggestionCard({ suggestion, loading }: OutfitSuggestionCardProps) {
  return (
    <section className="outfit-card">
      <h3 className="outfit-card__title">今天怎麼穿？</h3>
      {loading && <p className="outfit-card__empty">分析天氣中…</p>}
      {!loading && !suggestion && <p className="outfit-card__empty">暫無穿搭建議</p>}
      {!loading && suggestion && (
        <ul className="outfit-card__list">
          {suggestion.items.map((item) => (
            <li key={item.reasonCode} className="outfit-card__item">
              <span className="outfit-card__icon" role="img" aria-hidden="true">
                {OUTFIT_ICON_EMOJI[item.icon]}
              </span>
              <span>{item.text}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
