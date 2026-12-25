import { CLOSE_HOUR, CLOSE_LABEL, OPEN_HOUR, OPEN_LABEL } from "./hours";

export type ActivityType = "FUTSAL" | "PICKLEBALL";

export type ActivityPrice = {
  /** NPR per hour outside peak hours. */
  regular: number;
  /** NPR per hour during peak hours; null means no peak price. */
  peak: number | null;
};

export type PriceSettings = {
  futsal: ActivityPrice;
  pickleball: ActivityPrice;
  /** Peak hours run from peakStartHour (inclusive) to peakEndHour (exclusive). */
  peakStartHour: number;
  peakEndHour: number;
};

export const DEFAULT_PRICES: PriceSettings = {
  futsal: { regular: 1200, peak: null },
  pickleball: { regular: 800, peak: null },
  peakStartHour: 17,
  peakEndHour: CLOSE_HOUR,
};

function activityPrice(prices: PriceSettings, activity: ActivityType) {
  return activity === "PICKLEBALL" ? prices.pickleball : prices.futsal;
}

export function isPeakHour(prices: PriceSettings, hour: number) {
  return hour >= prices.peakStartHour && hour < prices.peakEndHour;
}

/** Price of the one-hour slot that starts at `hour`. */
export function priceForHour(prices: PriceSettings, activity: ActivityType, hour: number) {
  const price = activityPrice(prices, activity);
  return price.peak !== null && isPeakHour(prices, hour) ? price.peak : price.regular;
}

/** Every bookable hour's price for one activity, keyed by start hour. */
export function hourlyPrices(prices: PriceSettings, activity: ActivityType) {
  const result: Record<number, number> = {};
  for (let hour = OPEN_HOUR; hour < CLOSE_HOUR; hour++) result[hour] = priceForHour(prices, activity, hour);
  return result;
}

/** The cheapest hourly price for an activity ("from NPR …"). */
export function lowestPrice(prices: PriceSettings, activity?: ActivityType) {
  const list = activity ? [activityPrice(prices, activity)] : [prices.futsal, prices.pickleball];
  return Math.min(...list.flatMap((p) => (p.peak === null ? [p.regular] : [p.regular, p.peak])));
}

const isPrice = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 100 && value <= 100_000;

/** Checks settings sent from the admin screen. Returns an error message or the clean settings. */
export function parsePriceSettings(input: unknown): { ok: true; value: PriceSettings } | { ok: false; error: string } {
  const body = input as Partial<Record<keyof PriceSettings, unknown>> | null;
  const read = (raw: unknown, name: string): ActivityPrice | string => {
    const value = raw as { regular?: unknown; peak?: unknown } | null;
    if (!value || !isPrice(value.regular)) return `${name} regular price must be a whole number between 100 and 100,000.`;
    if (value.peak !== null && value.peak !== undefined && !isPrice(value.peak)) return `${name} peak price must be a whole number between 100 and 100,000, or empty.`;
    return { regular: value.regular, peak: (value.peak as number | null | undefined) ?? null };
  };
  const futsal = read(body?.futsal, "Futsal");
  if (typeof futsal === "string") return { ok: false, error: futsal };
  const pickleball = read(body?.pickleball, "Pickleball");
  if (typeof pickleball === "string") return { ok: false, error: pickleball };
  const start = Number(body?.peakStartHour);
  const end = Number(body?.peakEndHour);
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < OPEN_HOUR || end > CLOSE_HOUR || start >= end) {
    return { ok: false, error: `Peak hours must start before they end, between ${OPEN_LABEL} and ${CLOSE_LABEL}.` };
  }
  return { ok: true, value: { futsal, pickleball, peakStartHour: start, peakEndHour: end } };
}

/**
 * Trims saved peak hours to the opening hours, so shortening the day never
 * throws away the saved prices. Peak hours wholly outside the day are dropped.
 */
function fitPeakHours(stored: unknown): unknown {
  if (!stored || typeof stored !== "object") return stored;
  const saved = stored as PriceSettings;
  if (!(saved.peakStartHour < saved.peakEndHour)) return stored;
  const peakStartHour = Math.max(saved.peakStartHour, OPEN_HOUR);
  const peakEndHour = Math.min(saved.peakEndHour, CLOSE_HOUR);
  if (peakStartHour < peakEndHour) return { ...saved, peakStartHour, peakEndHour };
  return {
    futsal: { ...saved.futsal, peak: null },
    pickleball: { ...saved.pickleball, peak: null },
    peakStartHour: DEFAULT_PRICES.peakStartHour,
    peakEndHour: DEFAULT_PRICES.peakEndHour,
  };
}

/** Reads stored settings, falling back to defaults for anything missing or broken. */
export function withDefaults(stored: unknown): PriceSettings {
  const parsed = parsePriceSettings(fitPeakHours(stored));
  return parsed.ok ? parsed.value : DEFAULT_PRICES;
}
