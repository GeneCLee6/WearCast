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
import type { OutfitSuggestion } from '../../domain/entities/OutfitSuggestion';
import { OUTFIT_ICON, type OutfitLucideIcon } from '../weatherVisuals';
import { strings } from '../strings';

interface OutfitSuggestionCardProps {
  suggestion: OutfitSuggestion | null;
  loading?: boolean;
}

/** 圖示名稱 → lucide 元件。集中在此，weatherVisuals.ts 才能維持成不 import React 的純資料模組。 */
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
 * OutfitSuggestionCard：穿搭建議卡片。只負責把已經算好的 OutfitSuggestion 畫出來，
 * 不在元件裡寫「如果溫度 < 10 就顯示外套」這種判斷邏輯（SRP，見 RULES.md 1.1）。
 * 視覺上與天氣資料明確分隔（DESIGN.md 3.3）。
 */
export function OutfitSuggestionCard({ suggestion, loading }: OutfitSuggestionCardProps) {
  return (
    <section className="card outfit">
      <h3 className="card__title">{strings.outfit.title}</h3>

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

      {!loading && suggestion && (
        <ul className="outfit__list">
          {suggestion.items.map((item) => {
            const Icon = LUCIDE_BY_NAME[OUTFIT_ICON[item.icon]];
            return (
              <li key={item.reasonCode} className="outfit__item">
                <span className="outfit__icon">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <span className="outfit__text">{item.text}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
