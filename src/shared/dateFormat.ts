/**
 * Date and time formatting, centralised (DRY, RULES.md 2).
 * Forecast dates and cache timestamp checks all go through these helpers; no caller may reach for
 * new Date() and assemble a string by hand.
 *
 * The UI is English (see src/presentation/strings.ts), so these outputs are too. Adding a language
 * later means swapping these tables for a locale-aware lookup; no caller needs to change.
 */

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Turn an ISO date such as "2026-09-02" into a short weekday, or "Today" for today */
export function formatWeekday(isoDate: string, today: Date = new Date()): string {
  const date = new Date(`${isoDate}T00:00:00`);
  if (isoDate === toIsoDate(today)) return 'Today';
  return WEEKDAYS[date.getDay()];
}

/** Turn an ISO date into a short form like "2 Sep" */
export function formatMonthDay(isoDate: string): string {
  const [, month, day] = isoDate.split('-');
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
export function formatHour(timestampMs: number, now: number = Date.now(), utcOffsetSeconds?: number): string {
  const isCurrentHour = Math.abs(timestampMs - now) < 30 * 60 * 1000;
  if (isCurrentHour) return 'Now';
  const { hours } = clockParts(timestampMs, utcOffsetSeconds);
  return `${String(hours).padStart(2, '0')}:00`;
}

/** A clock time, such as "06:31" for sunrise and sunset */
export function formatClockTime(timestampMs: number, utcOffsetSeconds?: number): string {
  const { hours, minutes } = clockParts(timestampMs, utcOffsetSeconds);
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/** How long ago something happened, for notices like "Updated 3 min ago" */
export function formatRelativeMinutes(timestampMs: number, now: number = Date.now()): string {
  const diffMinutes = Math.max(0, Math.round((now - timestampMs) / 60000));
  if (diffMinutes < 1) return 'Updated just now';
  if (diffMinutes === 1) return 'Updated 1 min ago';
  if (diffMinutes < 60) return `Updated ${diffMinutes} min ago`;
  const diffHours = Math.round(diffMinutes / 60);
  return diffHours === 1 ? 'Updated 1 hour ago' : `Updated ${diffHours} hours ago`;
}
