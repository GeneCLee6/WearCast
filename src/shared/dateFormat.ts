/**
 * 日期/時間格式化，集中管理（DRY，見 RULES.md 第 2 節）。
 * 預報日期顯示、快取時間戳判斷都應使用這裡的工具，不允許各自 new Date() 後手動拼字串。
 *
 * 介面文字為英文（見 src/presentation/strings.ts 的說明），因此這裡輸出的也是英文；
 * 日後若要多語系，只需要把這幾個字典換成依語言挑選即可，呼叫端不必改。
 */

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** 將 ISO date string（例如 "2026-09-02"）轉為週幾的英文縮寫；今天則顯示 "Today" */
export function formatWeekday(isoDate: string, today: Date = new Date()): string {
  const date = new Date(`${isoDate}T00:00:00`);
  if (isoDate === toIsoDate(today)) return 'Today';
  return WEEKDAYS[date.getDay()];
}

/** 將 ISO date string 轉為 "2 Sep" 這種簡短顯示 */
export function formatMonthDay(isoDate: string): string {
  const [, month, day] = isoDate.split('-');
  return `${Number(day)} ${MONTHS[Number(month) - 1]}`;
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

/** 逐時預報的時間標籤，例如 "15:00"；若為當前時段則顯示 "Now" */
export function formatHour(timestampMs: number, now: number = Date.now()): string {
  const date = new Date(timestampMs);
  const isCurrentHour = Math.abs(timestampMs - now) < 30 * 60 * 1000;
  if (isCurrentHour) return 'Now';
  return `${String(date.getHours()).padStart(2, '0')}:00`;
}

/** 時鐘時間，例如日出/日落的 "06:31" */
export function formatClockTime(timestampMs: number): string {
  const date = new Date(timestampMs);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** 距離現在多久，用於「Updated 3 min ago」這類提示 */
export function formatRelativeMinutes(timestampMs: number, now: number = Date.now()): string {
  const diffMinutes = Math.max(0, Math.round((now - timestampMs) / 60000));
  if (diffMinutes < 1) return 'Updated just now';
  if (diffMinutes === 1) return 'Updated 1 min ago';
  if (diffMinutes < 60) return `Updated ${diffMinutes} min ago`;
  const diffHours = Math.round(diffMinutes / 60);
  return diffHours === 1 ? 'Updated 1 hour ago' : `Updated ${diffHours} hours ago`;
}
