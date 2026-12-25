import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { requireAdmin } from "@/src/lib/require-admin";
import { isUnauthorizedError } from "@/lib/utils/error-message";

/** Deletes a sale entered by mistake. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const { id } = await params;
    const { count } = await prisma.otherSale.deleteMany({ where: { id } });
    if (count === 0) return NextResponse.json({ error: "That sale was already deleted" }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (isUnauthorizedError(error)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    console.error("OTHER_SALE_DELETE_ERROR", error);
    return NextResponse.json({ error: "Failed to delete the sale" }, { status: 500 });
  }
}
