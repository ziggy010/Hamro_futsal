import { NextResponse } from "next/server";
import { prisma } from "../../../../src/lib/prisma";
import { requireAdmin } from "../../../../src/lib/require-admin";
import { getErrorMessage } from "@/lib/utils/error-message";
import { isUnauthorizedError } from "@/lib/utils/error-message";
import { takingsByMethod } from "@/lib/payment";
import { parseDateKey, venueDayRange, venueToday } from "@/lib/venue-time";

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const { searchParams } = new URL(req.url);
    const dateParam = searchParams.get("date");

    const targetDate = parseDateKey(dateParam) ?? venueToday();
    const { start, end } = venueDayRange(targetDate);

    const bookings = await prisma.booking.findMany({
      // Games played today, plus anything paid today (e.g. a later game paid
      // in advance). Future games aren't due yet, so they never count as pending.
      where: {
        OR: [
          { bookingDate: { gte: start, lt: end } },
          { paidAt: { gte: start, lt: end } },
        ],
        status: {
          in: ["PRIVATE_CONFIRMED", "OPEN_CONFIRMED", "OPEN_PENDING_FILL"],
        },
      },
      include: {
        user: { select: { id: true, name: true, phone: true, email: true } },
        slots: true,
        openGame: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    type BookingItem = (typeof bookings)[number];
    const playedToday = (b: BookingItem) => b.bookingDate >= start && b.bookingDate < end;

    const totalRevenue = bookings.filter(playedToday).reduce(
      (sum: number, b: BookingItem) => sum + b.totalPrice,
      0,
    );

    const collectedRevenue = bookings
      .filter((b: BookingItem) => b.paymentStatus === "PAID")
      .reduce(
        (sum: number, b: BookingItem) => sum + (b.paidAmount ?? b.totalPrice),
        0,
      );

    const pendingRevenue = bookings
      .filter((b: BookingItem) => b.paymentStatus === "PENDING" && playedToday(b))
      .reduce((sum: number, b: BookingItem) => sum + b.totalPrice, 0);

    const privateRevenue = bookings
      .filter(
        (b: BookingItem) =>
          b.bookingType === "PRIVATE" && b.paymentStatus === "PAID",
      )
      .reduce(
        (sum: number, b: BookingItem) => sum + (b.paidAmount ?? b.totalPrice),
        0,
      );

    const openRevenue = bookings
      .filter(
        (b: BookingItem) =>
          b.bookingType === "OPEN" && b.paymentStatus === "PAID",
      )
      .reduce(
        (sum: number, b: BookingItem) => sum + (b.paidAmount ?? b.totalPrice),
        0,
      );

    return NextResponse.json({
      success: true,
      totalRevenue,
      collectedRevenue,
      pendingRevenue,
      privateRevenue,
      openRevenue,
      takings: takingsByMethod(bookings, start, end),
      bookings,
    });
  } catch (error: unknown) {
    if (isUnauthorizedError(error)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    return NextResponse.json(
      {
        error: "Failed to fetch sales",
        details: getErrorMessage(error),
      },
      { status: 500 },
    );
  }
}
