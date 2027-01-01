import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "../../../../../src/lib/prisma";
import { requireAdmin } from "../../../../../src/lib/require-admin";
import { getErrorMessage, isUnauthorizedError } from "@/lib/utils/error-message";
import { bookingStart } from "@/lib/venue-time";

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = (await req.json()) as { seriesId?: string };
    if (!body.seriesId || !/^[0-9a-f-]{36}$/.test(body.seriesId)) {
      return NextResponse.json({ error: "Invalid weekly series" }, { status: 400 });
    }

    const cancelledCount = await prisma.$transaction(async (tx) => {
      const bookings = await tx.booking.findMany({
        where: { seriesId: body.seriesId, status: "PRIVATE_CONFIRMED" },
        include: { slots: { select: { startHour: true } }, _count: { select: { items: true, payments: true } } },
      });
      const now = new Date();
      const upcoming = bookings.filter((booking) =>
        booking.slots.length > 0 && bookingStart(booking.bookingDate, booking.slots) > now,
      );
      if (upcoming.some((booking) => booking.paymentStatus === "PAID" || booking._count.items > 0 || booking._count.payments > 0)) {
        throw new Error("PAID_FUTURE_VISIT");
      }
      if (!upcoming.length) throw new Error("NO_FUTURE_VISITS");

      const result = await tx.booking.updateMany({
        where: {
          id: { in: upcoming.map((booking) => booking.id) },
          status: "PRIVATE_CONFIRMED",
          paymentStatus: "PENDING",
        },
        data: { status: "CANCELLED" },
      });
      if (result.count !== upcoming.length) throw new Error("SERIES_CHANGED");
      return result.count;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ success: true, cancelledCount });
  } catch (error: unknown) {
    if (isUnauthorizedError(error)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const message = error instanceof Error ? error.message : "";
    if (message === "PAID_FUTURE_VISIT") {
      return NextResponse.json({ error: "A future visit already has a payment or items. Review that booking before cancelling the series." }, { status: 409 });
    }
    if (message === "NO_FUTURE_VISITS") {
      return NextResponse.json({ error: "No upcoming visits remain in this series" }, { status: 404 });
    }
    if (message === "SERIES_CHANGED" || (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034")) {
      return NextResponse.json({ error: "The series changed. Please refresh and try again." }, { status: 409 });
    }
    console.error("ADMIN_CANCEL_SERIES_ERROR", error);
    return NextResponse.json({ error: getErrorMessage(error, "Failed to cancel weekly series") }, { status: 500 });
  }
}
