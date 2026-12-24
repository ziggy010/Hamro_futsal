import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/prisma";
import { requireAdmin } from "@/src/lib/require-admin";
import { isUnauthorizedError } from "@/lib/utils/error-message";
import { addWalkins, hideWalkins, loadWalkinPlan } from "@/lib/walkin-import";

/** Walk-ins from past venue bookings who aren't saved customers, one per phone. */
export async function GET() {
  try {
    await requireAdmin();
    const { create } = await loadWalkinPlan(prisma);
    return NextResponse.json({
      walkins: create.map(({ digits, name, phone, bookings, lastBookedAt }) => ({ digits, name, phone, bookings, lastBookedAt })),
    });
  } catch (error) {
    if (isUnauthorizedError(error)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    console.error("WALKIN_LIST_ERROR", error);
    return NextResponse.json({ error: "Failed to load walk-ins" }, { status: 500 });
  }
}

/** Adds the chosen walk-ins as customers, or deletes them from the list. */
export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = await req.json().catch(() => null);
    const phones: unknown = body?.phones;
    if (!Array.isArray(phones) || phones.length === 0 || !phones.every((phone) => typeof phone === "string")) {
      return NextResponse.json({ error: "Choose at least one walk-in" }, { status: 400 });
    }
    if (body.action === "add") {
      return NextResponse.json({ success: true, ...(await addWalkins(prisma, phones)) });
    }
    if (body.action === "delete") {
      return NextResponse.json({ success: true, deleted: await hideWalkins(prisma, phones) });
    }
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) {
    if (isUnauthorizedError(error)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "One of these phone numbers was just saved. Refresh the page and try again." }, { status: 409 });
    }
    console.error("WALKIN_UPDATE_ERROR", error);
    return NextResponse.json({ error: "That didn't work. Nothing was changed." }, { status: 500 });
  }
}
