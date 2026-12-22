// Server only: reads and writes prices in the database.
import { prisma } from "@/src/lib/prisma";
import { DEFAULT_PRICES, withDefaults, type PriceSettings } from "@/lib/pricing";

const KEY = "prices";

/** Current prices from the database; defaults if none are saved yet. */
export async function getPriceSettings(): Promise<PriceSettings> {
  try {
    const row = await prisma.setting.findUnique({ where: { key: KEY } });
    return row ? withDefaults(row.value) : DEFAULT_PRICES;
  } catch (error) {
    console.error("PRICE_SETTINGS_READ_ERROR", error);
    return DEFAULT_PRICES;
  }
}

export async function savePriceSettings(prices: PriceSettings) {
  await prisma.setting.upsert({
    where: { key: KEY },
    create: { key: KEY, value: prices },
    update: { value: prices },
  });
}
