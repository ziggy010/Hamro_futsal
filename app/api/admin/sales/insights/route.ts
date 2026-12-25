import { NextResponse } from "next/server";
import { prisma } from "../../../../../src/lib/prisma";
import { requireAdmin } from "../../../../../src/lib/require-admin";
import { getErrorMessage, isUnauthorizedError } from "@/lib/utils/error-message";
import { buildSalesInsights, insightWindowStart, type InsightPeriod } from "@/lib/sales-insights";
import { parseDateKey, venueToday } from "@/lib/venue-time";

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const period: InsightPeriod =
      new URL(req.url).searchParams.get("period") === "month" ? "month" : "week";
    const now = new Date();

    const range = { gte: parseDateKey(insightWindowStart(period, now))!, lte: venueToday(now) };

    const [bookings, otherSales] = await Promise.all([prisma.booking.findMany({
      where: {
        bookingDate: range,
        status: { in: ["PRIVATE_CONFIRMED", "OPEN_PENDING_FILL", "OPEN_CONFIRMED", "NO_SHOW"] },
      },
      select: {
        bookingDate: true,
        status: true,
        paymentStatus: true,
        paidAmount: true,
        totalPrice: true,
        slots: { select: { startHour: true, activity: true } },
      },
    }), prisma.otherSale.findMany({ where: { saleDate: range }, select: { saleDate: true, amount: true } })]);

    return NextResponse.json({ success: true, ...buildSalesInsights(bookings, period, now, otherSales) });
  } catch (error: unknown) {
    if (isUnauthorizedError(error)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("SALES_INSIGHTS_ERROR", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to load sales insights") },
      { status: 500 },
    );
  }
}
