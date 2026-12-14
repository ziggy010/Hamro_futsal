// All venue times are Nepal time (UTC+5:45, no daylight saving), whatever
// timezone the server or browser runs in.
//
// Calendar dates (bookingDate, slotDate, blockDate) are stored as UTC midnight
// of the venue's calendar day, e.g. "2026-12-14" -> 2026-12-14T00:00:00.000Z.
// Slot hours are venue wall-clock hours on that day.

export const VENUE_TIME_ZONE = "Asia/Kathmandu";
const VENUE_OFFSET_MS = (5 * 60 + 45) * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** "yyyy-MM-dd" of the venue's calendar day at the given instant. */
export function venueDateKey(at: Date = new Date()) {
  return new Date(at.getTime() + VENUE_OFFSET_MS).toISOString().slice(0, 10);
}

/** Today's venue calendar date, in stored form. */
export function venueToday(now: Date = new Date()) {
  return parseDateKey(venueDateKey(now))!;
}

/**
 * Parses "yyyy-MM-dd" (or an ISO string starting with one) into the stored
 * form of that calendar date. Returns null when it is not a real date.
 */
export function parseDateKey(value: string | null | undefined) {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const [, y, m, d] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) {
    return null;
  }
  return date;
}

/**
 * "yyyy-MM-dd" of a stored calendar date. Also reads dates stored at venue
 * midnight (18:15 UTC the day before), as rows created on a Nepal-time
 * machine were.
 */
export function storedDateKey(date: Date | string) {
  return venueDateKey(new Date(date));
}

/** The real instant a venue hour starts on a stored calendar date. */
export function venueDateTime(date: Date | string, hour: number) {
  const day = parseDateKey(storedDateKey(date))!;
  return new Date(day.getTime() + hour * 60 * 60 * 1000 - VENUE_OFFSET_MS);
}

/** Start (inclusive) and end (exclusive) instants of a venue calendar day. */
export function venueDayRange(date: Date | string) {
  const start = venueDateTime(date, 0);
  return { start, end: new Date(start.getTime() + DAY_MS) };
}

/** When the earliest slot of a booking starts. */
export function bookingStart(date: Date | string, slots: { startHour: number }[]) {
  return venueDateTime(date, Math.min(...slots.map((slot) => slot.startHour)));
}

/** When the latest slot of a booking ends. */
export function bookingEnd(date: Date | string, slots: { endHour: number }[]) {
  return venueDateTime(date, Math.max(...slots.map((slot) => slot.endHour)));
}
