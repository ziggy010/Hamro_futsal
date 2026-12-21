import { parseDateKey, storedDateKey } from "./venue-time";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function weeklyBookingDates(startDateKey: string, weeks: number): Date[] {
  const start = parseDateKey(startDateKey);
  if (!start || !Number.isInteger(weeks) || weeks < 1 || weeks > 52) {
    throw new Error("INVALID_WEEKLY_BOOKING");
  }

  return Array.from({ length: weeks }, (_, index) => new Date(start.getTime() + index * WEEK_MS));
}

export function weeklyBookingEndLabel(startDateKey: string, weeks: number): string {
  return storedDateKey(weeklyBookingDates(startDateKey, weeks).at(-1)!);
}
