import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/src/lib/require-admin";
import { isUnauthorizedError } from "@/lib/utils/error-message";
import { parsePriceSettings } from "@/lib/pricing";
import { getPriceSettings, savePriceSettings } from "@/lib/price-settings";

export async function GET() {
  try {
    await requireAdmin();
    return NextResponse.json({ prices: await getPriceSettings() });
  } catch (error) {
    if (isUnauthorizedError(error)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    console.error("GET_PRICES_ERROR", error);
    return NextResponse.json({ error: "Failed to load prices" }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    await requireAdmin();
    const parsed = parsePriceSettings(await req.json().catch(() => null));
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    await savePriceSettings(parsed.value);
    // The home page shows prices and is cached; refresh it.
    revalidatePath("/");
    return NextResponse.json({ prices: parsed.value });
  } catch (error) {
    if (isUnauthorizedError(error)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    console.error("SAVE_PRICES_ERROR", error);
    return NextResponse.json({ error: "Failed to save prices" }, { status: 500 });
  }
}
