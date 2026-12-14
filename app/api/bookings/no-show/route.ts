import { NextResponse } from "next/server";
import { prisma } from "../../../../src/lib/prisma";
import { requireAdmin } from "../../../../src/lib/require-admin";
import { getErrorMessage, isUnauthorizedError } from "@/lib/utils/error-message";
import { bookingStart } from "@/lib/venue-time";

const ACTIVE_STATUSES = ["PRIVATE_CONFIRMED", "OPEN_PENDING_FILL", "OPEN_CONFIRMED"];

// Marks a booking as a no-show, or undoes that. Only once the game has started.
export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = await req.json();
    const bookingId = typeof body?.bookingId === "string" ? body.bookingId : "";
    const noShow = body?.noShow !== false;

    if (!bookingId) {
      return NextResponse.json({ error: "bookingId is required" }, { status: 400 });
    }

    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: { slots: { select: { startHour: true } } },
    });

    if (!booking) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    if (noShow) {
      if (!ACTIVE_STATUSES.includes(booking.status)) {
        return NextResponse.json({ error: "Only active bookings can be marked as a no-show" }, { status: 400 });
      }
      if (!booking.slots.length || bookingStart(booking.bookingDate, booking.slots) > new Date()) {
        return NextResponse.json({ error: "A booking can be marked as a no-show once its game has started" }, { status: 400 });
      }
    } else if (booking.status !== "NO_SHOW") {
      return NextResponse.json({ error: "This booking is not marked as a no-show" }, { status: 400 });
    }

    const updated = await prisma.booking.update({
      where: { id: bookingId },
      data: {
        status: noShow
          ? "NO_SHOW"
          : booking.bookingType === "PRIVATE" ? "PRIVATE_CONFIRMED" : "OPEN_CONFIRMED",
      },
    });

    return NextResponse.json({ success: true, booking: updated });
  } catch (error: unknown) {
    if (isUnauthorizedError(error)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("NO_SHOW_UPDATE_ERROR", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to update no-show") },
      { status: 500 },
    );
  }
}
