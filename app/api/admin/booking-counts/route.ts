import { NextResponse } from "next/server";
import { prisma } from "../../../../src/lib/prisma";
import { requireAdmin } from "../../../../src/lib/require-admin";
import {
  getErrorMessage,
  isUnauthorizedError,
} from "@/lib/utils/error-message";
import { parseDateKey, storedDateKey } from "@/lib/venue-time";

function parseDate(value: string | null) {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? parseDateKey(value) : null;
}

function getActivity(value: string | null) {
  return value === "PICKLEBALL" ? "PICKLEBALL" : "FUTSAL";
}

function getCourtNumber(value: string | null, activity: "FUTSAL" | "PICKLEBALL") {
  const court = Number(value);
  if (activity === "PICKLEBALL" && (court === 1 || court === 2)) return court;
  return 1;
}

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const { searchParams } = new URL(req.url);
    const from = parseDate(searchParams.get("from"));
    const to = parseDate(searchParams.get("to"));
    const activity = getActivity(searchParams.get("activity"));
    const courtNumber = getCourtNumber(searchParams.get("court"), activity);

    if (!from || !to || to <= from) {
      return NextResponse.json(
        { error: "A valid from and exclusive to date are required" },
        { status: 400 },
      );
    }

    const groupedBookings = await prisma.booking.groupBy({
      by: ["bookingDate"],
      where: {
        bookingDate: { gte: from, lt: to },
        status: {
          in: ["PRIVATE_CONFIRMED", "OPEN_PENDING_FILL", "OPEN_CONFIRMED"],
        },
        slots: {
          some: { activity, courtNumber },
        },
      },
      _count: { id: true },
      orderBy: { bookingDate: "asc" },
    });

    const counts = groupedBookings.reduce<Record<string, number>>(
      (totals, entry) => {
        const key = storedDateKey(entry.bookingDate);
        totals[key] = (totals[key] || 0) + entry._count.id;
        return totals;
      },
      {},
    );

    return NextResponse.json({ success: true, counts, activity, courtNumber });
  } catch (error: unknown) {
    if (isUnauthorizedError(error)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    return NextResponse.json(
      {
        error: "Failed to fetch booking counts",
        details: getErrorMessage(error),
      },
      { status: 500 },
    );
  }
}
