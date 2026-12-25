/**
 * Bookable hours, used by the booking pages, admin, emails and every place
 * that shows opening times. Change them here only.
 *
 * Shortened for now from 6 AM – 10 PM (6 and 22).
 */
export const OPEN_HOUR = 7;
/** The last slot ends at this hour. */
export const CLOSE_HOUR = 21;

export function hourLabel(hour: number) {
  return `${hour % 12 === 0 ? 12 : hour % 12} ${hour % 24 >= 12 ? "PM" : "AM"}`;
}

export const OPEN_LABEL = hourLabel(OPEN_HOUR);
export const CLOSE_LABEL = hourLabel(CLOSE_HOUR);
