import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { requireAdmin } from "@/src/lib/require-admin";
import { isUnauthorizedError } from "@/lib/utils/error-message";
import { parseOtherSale } from "@/lib/other-sale";

/** Records money from someone who bought something without playing. */
export async function POST(req: Request) {
  try {
    await requireAdmin();
    const parsed = parseOtherSale(await req.json().catch(() => null));
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const sale = await prisma.otherSale.create({ data: parsed.value });
    return NextResponse.json({ success: true, sale }, { status: 201 });
  } catch (error) {
    if (isUnauthorizedError(error)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    console.error("OTHER_SALE_CREATE_ERROR", error);
    return NextResponse.json({ error: "Failed to add the sale" }, { status: 500 });
  }
}
