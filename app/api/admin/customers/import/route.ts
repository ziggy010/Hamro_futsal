import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { requireAdmin } from "@/src/lib/require-admin";
import { isUnauthorizedError } from "@/lib/utils/error-message";
import { runWalkinImport } from "@/lib/walkin-import";

/** Saves every walk-in from past venue bookings as a customer (one per phone). */
export async function POST() {
  try {
    await requireAdmin();
    const result = await runWalkinImport(prisma);
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    if (isUnauthorizedError(error)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    console.error("WALKIN_IMPORT_ERROR", error);
    return NextResponse.json({ error: "Failed to save walk-ins as customers. Nothing was changed." }, { status: 500 });
  }
}
