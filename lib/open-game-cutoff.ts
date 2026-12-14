import { venueDateTime } from "./venue-time";

export const OPEN_GAME_CUTOFF_HOURS = 4;

type SlotLike = {
  startHour: number;
};

export function getOpenGameCutoffTime(
  bookingDate: Date,
  slots: SlotLike[],
): Date {
  if (!slots.length) {
    return new Date(bookingDate);
  }

  const earliestStartHour = Math.min(...slots.map((slot) => slot.startHour));
  return venueDateTime(bookingDate, earliestStartHour - OPEN_GAME_CUTOFF_HOURS);
}
