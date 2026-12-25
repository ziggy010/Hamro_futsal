import { CLOSE_HOUR, OPEN_HOUR } from "./hours";

export type IncomingSlot = { startHour: number; endHour: number; price: number };

/** `price` is the expected NPR for a slot: a flat number, or a function of its start hour. */
export function normalizeSlots(slots: IncomingSlot[], price: number | ((startHour: number) => number)) {
  const expected = typeof price === "number" ? () => price : price;
  const normalized = slots.map((slot) => ({
    startHour: Number(slot.startHour),
    endHour: Number(slot.endHour),
    price: Number(slot.price),
  })).sort((a, b) => a.startHour - b.startHour);

  if (normalized.length === 0 || normalized.length > 2) throw new Error("INVALID_SLOT_SELECTION");
  for (const slot of normalized) {
    if (!Number.isInteger(slot.startHour) || !Number.isInteger(slot.endHour) ||
        slot.startHour < OPEN_HOUR || slot.endHour > CLOSE_HOUR || slot.endHour !== slot.startHour + 1) {
      throw new Error("INVALID_SLOT_SELECTION");
    }
    if (slot.price !== expected(slot.startHour)) throw new Error("INVALID_SLOT_PRICE");
  }
  if (normalized.length === 2 && normalized[1].startHour !== normalized[0].endHour) {
    throw new Error("INVALID_SLOT_SELECTION");
  }
  return normalized;
}
