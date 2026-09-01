/**
 * City：城市代表資料。
 * 所有層（清單、搜尋、詳細頁）都必須使用這個型別，不允許各自定義相似但不同的城市物件形狀（DRY，見 RULES.md 第 2 節）。
 */
export interface City {
  /** 穩定唯一識別碼（建議用 "緯度,經度" 或搜尋 API 回傳的 id 組成，避免改名造成 key 改變） */
  id: string;
  /** 中文名稱，例如「新竹」 */
  nameZh: string;
  /** 英文名稱，例如「Hsinchu」 */
  nameEn: string;
  /** 國家/地區中文名稱，例如「台灣」 */
  countryZh: string;
  /** 國家/地區英文名稱，例如「Taiwan」 */
  countryEn: string;
  latitude: number;
  longitude: number;
  /** 使用者自訂排序值，數字越小越前面 */
  sortOrder: number;
}

/** 建立 City 的工廠函式，統一負責產生 id，避免各處呼叫端各自拼字串（DRY / KISS） */
export function createCity(params: Omit<City, 'id'>): City {
  const id = `${params.latitude.toFixed(4)},${params.longitude.toFixed(4)}`;
  return { id, ...params };
}
