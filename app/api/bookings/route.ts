import { NextResponse } from "next/server";
import { prisma } from "../../../src/lib/prisma";
import { requireAdmin } from "../../../src/lib/require-admin";
import {
  getErrorMessage,
  isUnauthorizedError,
} from "@/lib/utils/error-message";

export async function GET() {
  try {
    await requireAdmin();

    const bookings = await prisma.booking.findMany({
      where: {
        status: {
          not: "CANCELLED",
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      // Only what the admin screens show: never send password hashes or
      // other account fields to the browser.
      select: {
        id: true,
        status: true,
        bookingDate: true,
        customerName: true,
        customerPhone: true,
        seriesId: true,
        paymentStatus: true,
        paidAt: true,
        paidAmount: true,
        paymentMethod: true,
        paymentNote: true,
        totalPrice: true,
        createdAt: true,
        user: { select: { id: true, name: true, phone: true, email: true } },
        slots: {
          select: { id: true, startHour: true, endHour: true, price: true, activity: true, courtNumber: true },
        },
      },
    });

    return NextResponse.json({
      success: true,
      bookings,
    });
  } catch (error: unknown) {
    if (isUnauthorizedError(error)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    console.error("GET_BOOKINGS_ERROR", error);

    return NextResponse.json(
      {
        success: false,
        error: getErrorMessage(error, "Failed to fetch bookings"),
      },
      { status: 500 },
    );
  }
}
