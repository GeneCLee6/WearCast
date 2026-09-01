/**
 * OutfitSuggestion：穿搭建議產生器的輸出型別。
 */

/** 建議項目對應的圖示 key，Presentation 層依此 key 選擇實際圖示元件（見 DESIGN.md 第 4 節） */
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
  /** 顯示給使用者的建議文字，例如「建議攜帶薄外套」 */
  text: string;
  /**
   * 觸發此建議的規則 id，供除錯與未來擴充追蹤（例如 UI 想顯示「為什麼會有這個建議」）。
   * 對應 ARCHITECTURE.md 中 OutfitSuggestion 的「觸發原因」欄位。
   */
  reasonCode: string;
}

export interface OutfitSuggestion {
  cityId: string;
  items: OutfitAdviceItem[];
  /** 產生建議所依據的資料時間戳，方便與天氣資料的新鮮度對齊 */
  generatedAt: number;
}
