import { NextResponse } from "next/server";
import { prisma } from "../../../../src/lib/prisma";
import { requireAdmin } from "../../../../src/lib/require-admin";
import { isPaymentMethod, parsePaymentNote, PAYMENT_NOTE_MAX } from "@/lib/payment";
import {
  getErrorMessage,
  isUnauthorizedError,
} from "@/lib/utils/error-message";

/**
 * Records a payment. With `action: "correct"` it changes a payment already
 * recorded, and with `action: "undo"` it makes the booking unpaid again.
 */
export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = await req.json();
    const { bookingId, paymentMethod } = body;
    const action = body.action ?? "record";
    const paidAmount = Number(body.paidAmount);
    const paymentNote = parsePaymentNote(body.paymentNote);

    if (!bookingId) {
      return NextResponse.json(
        { error: "bookingId is required" },
        { status: 400 },
      );
    }

    if (action !== "record" && action !== "correct" && action !== "undo") {
      return NextResponse.json({ error: "Unknown payment action" }, { status: 400 });
    }

    if (action !== "undo" && (!Number.isInteger(paidAmount) || paidAmount < 0 || paidAmount > 1_000_000)) {
      return NextResponse.json(
        { error: "Enter a valid paid amount between NPR 0 and NPR 1,000,000" },
        { status: 400 },
      );
    }

    if (action !== "undo" && !isPaymentMethod(paymentMethod)) {
      return NextResponse.json(
        { error: "Choose cash or QR. If you don't see the choice, refresh the page." },
        { status: 400 },
      );
    }

    if (action !== "undo" && paymentNote === undefined) {
      return NextResponse.json(
        { error: `Keep the note under ${PAYMENT_NOTE_MAX} characters` },
        { status: 400 },
      );
    }

    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
    });

    if (!booking) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    if (
      booking.status === "CANCELLED" ||
      booking.status === "OPEN_EXPIRED"
    ) {
      return NextResponse.json(
        { error: "Payments can't be changed on inactive bookings" },
        { status: 400 },
      );
    }

    if (action !== "record") {
      if (booking.paymentStatus !== "PAID") {
        return NextResponse.json(
          { error: "This booking isn't marked paid. Refresh the page and try again." },
          { status: 409 },
        );
      }

      const corrected = await prisma.booking.update({
        where: { id: bookingId },
        // A correction keeps paidAt, so the money stays on the day it was received.
        data: action === "correct"
          ? { paidAmount, paymentMethod, paymentNote }
          : { paymentStatus: "PENDING", paidAt: null, paidAmount: null, paymentMethod: null, paymentNote: null },
      });

      return NextResponse.json({ success: true, booking: corrected });
    }

    if (booking.paymentStatus === "PAID") {
      return NextResponse.json({
        success: true,
        booking,
      });
    }

    const updatedBooking = await prisma.booking.update({
      where: { id: bookingId },
      data: {
        paymentStatus: "PAID",
        paidAt: new Date(),
        paidAmount,
        paymentMethod,
        paymentNote,
      },
    });

    return NextResponse.json({
      success: true,
      booking: updatedBooking,
    });
  } catch (error: unknown) {
    if (isUnauthorizedError(error)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    return NextResponse.json(
      {
        error: "Failed to mark booking as paid",
        details: getErrorMessage(error),
      },
      { status: 500 },
    );
  }
}
