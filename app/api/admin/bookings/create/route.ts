import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../../../../../src/lib/prisma";
import { requireAdmin } from "../../../../../src/lib/require-admin";
import { priceForHour, type ActivityType } from "../../../../../lib/pricing";
import { CLOSE_HOUR, OPEN_HOUR } from "@/lib/hours";
import { getPriceSettings } from "@/lib/price-settings";
import { isPaymentMethod, type PaymentMethod } from "@/lib/payment";
import { getErrorMessage, isUnauthorizedError } from "@/lib/utils/error-message";
import { storedDateKey, venueDateTime } from "@/lib/venue-time";
import { weeklyBookingDates } from "@/lib/weekly-booking";

type AdminBookingBody = {
  name?: string;
  phone?: string;
  bookingDate?: string;
  startHour?: number;
  endHour?: number;
  activity?: ActivityType;
  courtNumber?: number;
  paymentStatus?: "PENDING" | "PAID";
  paidAmount?: number;
  paymentMethod?: PaymentMethod;
  repeatWeeks?: number;
  customerId?: string;
};

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = (await req.json()) as AdminBookingBody;
    const name = body.name?.trim() || "";
    const phone = body.phone?.trim() || "";
    const activity: ActivityType = body.activity === "PICKLEBALL" ? "PICKLEBALL" : "FUTSAL";
    const courtNumber = activity === "PICKLEBALL" ? Number(body.courtNumber) : 1;
    const startHour = Number(body.startHour);
    const endHour = Number(body.endHour);
    const paymentStatus = body.paymentStatus === "PAID" ? "PAID" : "PENDING";
    const repeatWeeks = body.repeatWeeks ?? 1;

    if (paymentStatus === "PAID" && (typeof body.paidAmount !== "number" || !Number.isInteger(body.paidAmount) || body.paidAmount < 0)) {
      return NextResponse.json({ error: "Enter a valid amount collected" }, { status: 400 });
    }
    if (paymentStatus === "PAID" && !isPaymentMethod(body.paymentMethod)) {
      return NextResponse.json({ error: "Choose cash or QR. If you don't see the choice, refresh the page." }, { status: 400 });
    }
    if (paymentStatus === "PAID" && repeatWeeks > 1) {
      return NextResponse.json({ error: "Record payments for recurring bookings individually" }, { status: 400 });
    }

    if (!name || !/^[0-9+\-\s]{7,15}$/.test(phone) || !body.bookingDate) {
      return NextResponse.json(
        { error: "Customer name, valid phone number, and date are required" },
        { status: 400 },
      );
    }

    if (
      !Number.isInteger(startHour) ||
      !Number.isInteger(endHour) ||
      startHour < OPEN_HOUR ||
      endHour > CLOSE_HOUR ||
      endHour !== startHour + 1 ||
      !Number.isInteger(courtNumber) ||
      courtNumber < 1 ||
      (activity === "PICKLEBALL" && courtNumber > 2)
    ) {
      return NextResponse.json({ error: "Invalid slot or court" }, { status: 400 });
    }

    let dates: Date[];
    try {
      dates = weeklyBookingDates(body.bookingDate, repeatWeeks);
    } catch {
      return NextResponse.json({ error: "Choose a valid date and 1 to 52 weeks" }, { status: 400 });
    }
    if (repeatWeeks > 1 && venueDateTime(dates[0], startHour) <= new Date()) {
      return NextResponse.json({ error: "Weekly bookings must start at an upcoming hour" }, { status: 400 });
    }

    // Attach the booking to a saved customer: the one picked from the
    // suggestions, otherwise whoever has exactly this phone number.
    const customer = await prisma.user.findFirst({
      where: body.customerId ? { id: body.customerId, role: "USER" } : { phone, role: "USER" },
      select: { id: true },
    });
    if (body.customerId && !customer) {
      return NextResponse.json({ error: "That customer no longer exists" }, { status: 400 });
    }

    const hourlyRate = priceForHour(await getPriceSettings(), activity, startHour);
    const seriesId = repeatWeeks > 1 ? randomUUID() : null;
    const result = await prisma.$transaction(async (tx) => {
      const [existingSlot, existingBlock] = await Promise.all([
        tx.bookingSlot.findFirst({
          where: {
            slotDate: { in: dates },
            activity,
            courtNumber,
            startHour: { lt: endHour },
            endHour: { gt: startHour },
            booking: {
              status: { in: ["PRIVATE_CONFIRMED", "OPEN_PENDING_FILL", "OPEN_CONFIRMED"] },
            },
          },
          orderBy: { slotDate: "asc" },
        }),
        tx.slotBlock.findFirst({
          where: {
            blockDate: { in: dates },
            activity,
            courtNumber,
            startHour: { lt: endHour },
            endHour: { gt: startHour },
          },
          orderBy: { blockDate: "asc" },
        }),
      ]);

      if (existingSlot) throw new Error(`SLOT_ALREADY_BOOKED:${storedDateKey(existingSlot.slotDate)}`);
      if (existingBlock) throw new Error(`BLOCKED_SLOT:${storedDateKey(existingBlock.blockDate)}`);

      const createdIds: string[] = [];
      for (const bookingDate of dates) {
        const booking = await tx.booking.create({
          data: {
            userId: customer?.id ?? null,
            customerName: name,
            customerPhone: phone,
            seriesId,
            bookingType: "PRIVATE",
            status: "PRIVATE_CONFIRMED",
            bookingDate,
            playersCount: activity === "PICKLEBALL" ? 4 : 10,
            paymentStatus,
            paidAt: paymentStatus === "PAID" ? new Date() : null,
            paidAmount: paymentStatus === "PAID" ? body.paidAmount : null,
            paymentMethod: paymentStatus === "PAID" ? body.paymentMethod : null,
            totalPrice: hourlyRate,
            notes: seriesId ? "Weekly series created by venue admin" : "Created by venue admin",
            slots: {
              create: {
                slotDate: bookingDate,
                startHour,
                endHour,
                price: hourlyRate,
                activity,
                courtNumber,
              },
            },
          },
          select: { id: true },
        });
        createdIds.push(booking.id);
      }
      return createdIds;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 60000 });

    return NextResponse.json({ success: true, bookingId: result[0], createdCount: result.length, seriesId }, { status: 201 });
  } catch (error: unknown) {
    if (isUnauthorizedError(error)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const message = error instanceof Error ? error.message : "";
    if (message.startsWith("SLOT_ALREADY_BOOKED:")) {
      return NextResponse.json({ error: `Already booked on ${message.split(":")[1]}. No bookings were created.` }, { status: 409 });
    }
    if (message.startsWith("BLOCKED_SLOT:")) {
      return NextResponse.json({ error: `Blocked on ${message.split(":")[1]}. No bookings were created.` }, { status: 409 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json({ error: "A slot changed during booking. Please try again." }, { status: 409 });
    }

    console.error("ADMIN_BOOKING_CREATE_ERROR", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to create booking") },
      { status: 500 },
    );
  }
}
