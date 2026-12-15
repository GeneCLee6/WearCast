/**
 * Date and time formatting, centralised (DRY, RULES.md 2).
 * Forecast dates and cache timestamp checks all go through these helpers; no caller may reach for
 * new Date() and assemble a string by hand.
 *
 * Every human-readable output takes an optional `locale` (English by default, matching the UI's
 * default language - see src/presentation/strings.ts). The tables are written out by hand rather
 * than read from Intl so the output is identical in every browser and in tests.
 */
import type { Locale } from './locale.ts';

const WEEKDAYS: Record<Locale, readonly string[]> = {
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  'zh-TW': ['週日', '週一', '週二', '週三', '週四', '週五', '週六'],
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const TODAY: Record<Locale, string> = { en: 'Today', 'zh-TW': '今天' };
const NOW: Record<Locale, string> = { en: 'Now', 'zh-TW': '現在' };

/** Turn an ISO date such as "2026-09-02" into a short weekday, or "Today" for today */
export function formatWeekday(isoDate: string, today: Date = new Date(), locale: Locale = 'en'): string {
  const date = new Date(`${isoDate}T00:00:00`);
  if (isoDate === toIsoDate(today)) return TODAY[locale];
  return WEEKDAYS[locale][date.getDay()];
}

/** Turn an ISO date into a short form like "2 Sep" (or "9/2" in Chinese) */
export function formatMonthDay(isoDate: string, locale: Locale = 'en'): string {
  const [, month, day] = isoDate.split('-');
  if (locale === 'zh-TW') return `${Number(month)}/${Number(day)}`;
  return `${Number(day)} ${MONTHS[Number(month) - 1]}`;
}

/** Turn a Date into an ISO date string (local-timezone YYYY-MM-DD), used to detect today */
export function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Whether a cache entry is still within its lifetime */
export function isCacheValid(expiresAt: number, now: number = Date.now()): boolean {
  return now < expiresAt;
}

/**
 * Split a timestamp into hours and minutes as they appear in a given UTC offset.
 *
 * The trick is to shift the instant by the offset and then read UTC fields: reading local fields
 * would apply the viewer's timezone a second time. With no offset supplied, the viewer's own
 * timezone is the honest fallback.
 */
function clockParts(timestampMs: number, utcOffsetSeconds?: number): { hours: number; minutes: number } {
  if (utcOffsetSeconds === undefined) {
    const local = new Date(timestampMs);
    return { hours: local.getHours(), minutes: local.getMinutes() };
  }
  const shifted = new Date(timestampMs + utcOffsetSeconds * 1000);
  return { hours: shifted.getUTCHours(), minutes: shifted.getUTCMinutes() };
}

/** The label for an hourly entry, e.g. "15:00", or "Now" for the current slot */
export function formatHour(
  timestampMs: number,
  now: number = Date.now(),
  utcOffsetSeconds?: number,
  locale: Locale = 'en',
): string {
  const isCurrentHour = Math.abs(timestampMs - now) < 30 * 60 * 1000;
  if (isCurrentHour) return NOW[locale];
  const { hours } = clockParts(timestampMs, utcOffsetSeconds);
  return `${String(hours).padStart(2, '0')}:00`;
}

/** A clock time, such as "06:31" for sunrise and sunset */
export function formatClockTime(timestampMs: number, utcOffsetSeconds?: number): string {
  const { hours, minutes } = clockParts(timestampMs, utcOffsetSeconds);
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/** How long ago something happened, for notices like "Updated 3 min ago" */
export function formatRelativeMinutes(timestampMs: number, now: number = Date.now(), locale: Locale = 'en'): string {
  const diffMinutes = Math.max(0, Math.round((now - timestampMs) / 60000));
  if (locale === 'zh-TW') {
    if (diffMinutes < 1) return '剛剛更新';
    if (diffMinutes < 60) return `${diffMinutes} 分鐘前更新`;
    return `${Math.round(diffMinutes / 60)} 小時前更新`;
  }
  if (diffMinutes < 1) return 'Updated just now';
  if (diffMinutes === 1) return 'Updated 1 min ago';
  if (diffMinutes < 60) return `Updated ${diffMinutes} min ago`;
  const diffHours = Math.round(diffMinutes / 60);
  return diffHours === 1 ? 'Updated 1 hour ago' : `Updated ${diffHours} hours ago`;
}
