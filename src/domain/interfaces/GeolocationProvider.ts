/**
 * GeolocationProvider：定位查詢的抽象介面。
 * 依 ISP 原則與 WeatherApiClient 分離——一個只做天氣查詢的 Adapter 不需要被迫實作定位方法。
 * v1 尚未使用（PRD.md 未列為 MVP 範圍），先定義介面以符合 ARCHITECTURE.md 的規劃，
 * 但目前沒有任何實作 import 或使用它，避免 KISS 原則所說的「為了假設中不會發生的需求預先設計」。
 */
export interface GeolocationProvider {
  /** 取得目前裝置座標，若使用者拒絕授權或環境不支援則應 reject */
  getCurrentPosition(): Promise<{ latitude: number; longitude: number }>;
}
