/**
 * 日期/時間格式化，集中管理（DRY，見 RULES.md 第 2 節）。
 * 7 天預報的日期顯示、快取時間戳判斷都應使用這裡的工具，不允許各自 new Date() 後手動拼字串。
 */

const WEEKDAYS_ZH = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];

/** 將 ISO date string（例如 "2026-09-02"）轉為「週幾」中文顯示 */
export function formatWeekday(isoDate: string, today: Date = new Date()): string {
  const date = new Date(`${isoDate}T00:00:00`);
  const todayIso = toIsoDate(today);
  if (isoDate === todayIso) return '今天';
  return WEEKDAYS_ZH[date.getDay()];
}

/** 將 ISO date string 轉為 "9/2" 這種簡短月/日顯示 */
export function formatMonthDay(isoDate: string): string {
  const [, month, day] = isoDate.split('-');
  return `${Number(month)}/${Number(day)}`;
}

/** 將 Date 轉為 ISO date string（本地時區的 YYYY-MM-DD），用於比對「今天」 */
export function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** 判斷快取是否仍在有效期內 */
export function isCacheValid(expiresAt: number, now: number = Date.now()): boolean {
  return now < expiresAt;
}

/** 距離現在多久，用於「資料更新於 3 分鐘前」這類提示 */
export function formatRelativeMinutes(timestampMs: number, now: number = Date.now()): string {
  const diffMinutes = Math.max(0, Math.round((now - timestampMs) / 60000));
  if (diffMinutes < 1) return '剛剛更新';
  if (diffMinutes < 60) return `${diffMinutes} 分鐘前更新`;
  const diffHours = Math.round(diffMinutes / 60);
  return `${diffHours} 小時前更新`;
}
