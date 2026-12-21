import { NextResponse } from "next/server";
import { prisma } from "../../../../../src/lib/prisma";
import { requireAdmin } from "../../../../../src/lib/require-admin";
import { isUnauthorizedError } from "@/lib/utils/error-message";
import { storedDateKey } from "@/lib/venue-time";

export async function GET() {
  try {
    await requireAdmin();
    const bookings = await prisma.booking.findMany({
      where: { seriesId: { not: null } },
      select: {
        id: true,
        seriesId: true,
        customerName: true,
        customerPhone: true,
        bookingDate: true,
        status: true,
        paymentStatus: true,
        totalPrice: true,
        paidAmount: true,
        slots: {
          select: { activity: true, courtNumber: true, startHour: true, endHour: true },
          orderBy: { startHour: "asc" },
        },
      },
      orderBy: { bookingDate: "asc" },
    });

    return NextResponse.json({
      seriesBookings: bookings.map((booking) => ({
        ...booking,
        bookingDate: storedDateKey(booking.bookingDate),
      })),
    });
  } catch (error: unknown) {
    if (isUnauthorizedError(error)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("ADMIN_BOOKING_SERIES_ERROR", error);
    return NextResponse.json({ error: "Failed to load regular bookings" }, { status: 500 });
  }
}
