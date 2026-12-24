import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { requireAdmin } from "@/src/lib/require-admin";
import { isUnauthorizedError } from "@/lib/utils/error-message";
import { digitsOf } from "@/lib/walkin-import";
import type { DirectoryEntry } from "@/lib/customer-input";

/**
 * Names and phones for the admin booking form's suggestions: saved customers,
 * plus walk-in names from past venue bookings that aren't saved customers
 * and haven't been deleted from the walk-in list.
 */
export async function GET() {
  try {
    await requireAdmin();
    const [users, guests, hidden] = await Promise.all([
      prisma.user.findMany({
        where: { role: "USER" },
        select: { id: true, name: true, phone: true, email: true },
      }),
      prisma.booking.findMany({
        where: { userId: null, customerPhone: { not: null } },
        select: { customerName: true, customerPhone: true },
        distinct: ["customerPhone"],
        orderBy: { createdAt: "desc" },
        take: 1000,
      }),
      prisma.hiddenWalkin.findMany({ select: { phone: true } }),
    ]);

    const skip = new Set([...users.map((user) => digitsOf(user.phone ?? "")), ...hidden.map((h) => h.phone)]);
    const entries: DirectoryEntry[] = [
      ...users.map((user) => ({ id: user.id, name: user.name, phone: user.phone ?? "", email: user.email })),
      ...guests
        .filter((guest) => guest.customerPhone && !skip.has(digitsOf(guest.customerPhone)))
        .map((guest) => ({ id: null, name: guest.customerName, phone: guest.customerPhone!, email: null })),
    ];
    return NextResponse.json({ entries });
  } catch (error) {
    if (isUnauthorizedError(error)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    console.error("CUSTOMER_DIRECTORY_ERROR", error);
    return NextResponse.json({ error: "Failed to load customers" }, { status: 500 });
  }
}
