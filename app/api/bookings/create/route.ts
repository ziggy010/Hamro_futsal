import { after, NextResponse } from "next/server";
import { prisma } from "../../../../src/lib/prisma";
import { Prisma as PrismaClient } from "@prisma/client";
import { auth } from "../../../../auth";
import { getOpenGameCutoffTime } from "../../../../lib/open-game-cutoff";
import { priceForHour, type ActivityType } from "../../../../lib/pricing";
import { getPriceSettings } from "@/lib/price-settings";
import { OPEN_GAMES_ENABLED } from "../../../../lib/features";
import { bookingEmail, emailConfigured, sendEmail, sendVenueAlert } from "@/lib/email";
import { clientIp, rateLimited } from "@/lib/rate-limit";
import { normalizeSlots, type IncomingSlot } from "@/lib/booking-rules";
import { bookingStart, parseDateKey } from "@/lib/venue-time";

type BookingBody = {
  name: string;
  phone: string;
  email?: string;
  bookingDate: string;
  bookingType: "PRIVATE" | "OPEN";
  playersCount: number;
  totalPrice: number;
  slots: IncomingSlot[];
  activity?: ActivityType;
  courtNumber?: number;
};

export async function POST(req: Request) {
  try {
    const session = await auth();

    if (!session?.user?.email) {
      return NextResponse.json(
        { error: "You must be logged in to book a slot" },
        { status: 401 },
      );
    }
    if (await rateLimited(`booking:ip:${clientIp(req)}`, 20, 60 * 60_000) ||
        await rateLimited(`booking:email:${session.user.email}`, 8, 60 * 60_000)) {
      return NextResponse.json({ error: "Too many booking attempts. Please try again later." }, { status: 429 });
    }
    const sessionEmail = session.user.email;
    const body = (await req.json()) as BookingBody;

    const { name, phone, bookingDate, bookingType, playersCount, slots } = body;
    const activity: ActivityType = body.activity === "PICKLEBALL" ? "PICKLEBALL" : "FUTSAL";
    const courtNumber = activity === "PICKLEBALL" ? Number(body.courtNumber) : 1;
    const prices = await getPriceSettings();

    if (!Number.isInteger(courtNumber) || courtNumber < 1 || courtNumber > 2) {
      return NextResponse.json({ error: "Please choose a valid court" }, { status: 400 });
    }

    if (!OPEN_GAMES_ENABLED && bookingType === "OPEN") {
      return NextResponse.json(
        { error: "Open games are temporarily unavailable" },
        { status: 400 },
      );
    }

    const safeName = name?.trim() || "";
    const safePhone = phone?.trim() || "";
    const normalizedSlots = normalizeSlots(slots || [], (hour) => priceForHour(prices, activity, hour));
    const safePlayersCount = bookingType === "PRIVATE"
      ? activity === "PICKLEBALL" ? 4 : 10
      : Number(playersCount);
    const expectedTotal = normalizedSlots.reduce((sum, slot) => sum + slot.price, 0);

    if (
      !safeName ||
      !bookingDate ||
      !bookingType ||
      !safePlayersCount ||
      !normalizedSlots.length
    ) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 },
      );
    }

    if (safePlayersCount < 1 || safePlayersCount > 10) {
      return NextResponse.json(
        { error: "Players count must be between 1 and 10" },
        { status: 400 },
      );
    }

    const normalizedDate = parseDateKey(bookingDate);

    if (!normalizedDate) {
      return NextResponse.json(
        { error: "Invalid booking date" },
        { status: 400 },
      );
    }

    const now = new Date();
    const gameStart = bookingStart(normalizedDate, normalizedSlots);

    if (gameStart <= now) {
      return NextResponse.json(
        { error: "Please choose an upcoming slot" },
        { status: 400 },
      );
    }

    let user = await prisma.user.findUnique({
      where: { email: sessionEmail },
    });

    if (!user) {
      throw new Error("USER_NOT_FOUND");
    }

    const nextPhone = safePhone || user.phone || "";

    if (!nextPhone) {
      throw new Error("PHONE_REQUIRED");
    }

    if (!user.name && safeName) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          name: safeName,
          phone: nextPhone,
        },
      });
    } else if (user.name !== safeName || user.phone !== nextPhone) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          name: safeName,
          phone: nextPhone,
        },
      });
    }

    const result = await prisma.$transaction(
      async (tx) => {
        const blockedSlots = await tx.slotBlock.findMany({
          where: {
            blockDate: normalizedDate,
            activity,
            courtNumber,
          },
        });

        type BlockedSlotItem = (typeof blockedSlots)[number];

        for (const slot of normalizedSlots) {
          const isBlocked = blockedSlots.some(
            (b: BlockedSlotItem) =>
              b.startHour === slot.startHour && b.endHour === slot.endHour,
          );

          if (isBlocked) {
            throw new Error("BLOCKED_SLOT");
          }
        }

        const existingSlots = await tx.bookingSlot.findMany({
          where: {
            slotDate: normalizedDate,
            activity,
            courtNumber,
            booking: {
              status: {
                in: [
                  "PRIVATE_CONFIRMED",
                  "OPEN_PENDING_FILL",
                  "OPEN_CONFIRMED",
                ],
              },
            },
          },
        });

        type ExistingSlotItem = (typeof existingSlots)[number];

        for (const slot of normalizedSlots) {
          const isTaken = existingSlots.some(
            (s: ExistingSlotItem) =>
              s.startHour === slot.startHour && s.endHour === slot.endHour,
          );

          if (isTaken) {
            throw new Error("SLOT_ALREADY_BOOKED");
          }
        }

        const booking = await tx.booking.create({
          data: {
            userId: user.id,
            customerName: user.name,
            customerPhone: user.phone,
            bookingType,
            status:
              bookingType === "PRIVATE"
                ? "PRIVATE_CONFIRMED"
                : "OPEN_PENDING_FILL",
            bookingDate: normalizedDate,
            playersCount: safePlayersCount,
            totalPrice: expectedTotal,
            slots: {
              create: normalizedSlots.map((slot) => ({
                slotDate: normalizedDate,
                startHour: slot.startHour,
                endHour: slot.endHour,
                price: slot.price,
                activity,
                courtNumber,
              })),
            },
            ...(bookingType === "OPEN"
              ? {
                  openGame: {
                    create: {
                      status: "PENDING_FILL",
                      currentPlayers: safePlayersCount,
                      minPlayers: 6,
                      maxPlayers: 10,
                      cutoffTime: getOpenGameCutoffTime(
                        normalizedDate,
                        normalizedSlots,
                      ),
                    },
                  },
                }
              : {}),
          },
          include: {
            user: true,
            slots: true,
            openGame: true,
          },
        });

        return booking;
      },
      {
        timeout: 15000,
      },
    );

    let confirmationEmailSent = false;
    if (result.user?.email && emailConfigured()) {
      try {
        await sendEmail(result.user.email, "Your Strike Yard slot is booked", bookingEmail(result), `booking-${result.id}`);
        confirmationEmailSent = true;
      } catch (error) {
        console.error("BOOKING_CONFIRMATION_EMAIL_ERROR", result.id, error);
      }
    }

    after(() => sendVenueAlert(result));

    return NextResponse.json(
      { success: true, booking: result, confirmationEmailSent },
      { status: 201 },
    );
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : "";

    if (errorMessage === "BLOCKED_SLOT") {
      return NextResponse.json(
        { error: "One or more selected slots are blocked" },
        { status: 400 },
      );
    }

    if (errorMessage === "SLOT_ALREADY_BOOKED") {
      return NextResponse.json(
        { error: "One or more selected slots are already booked" },
        { status: 400 },
      );
    }

    if (errorMessage === "INVALID_SLOT_SELECTION") {
      return NextResponse.json(
        { error: "Please choose one hour or two continuous hours" },
        { status: 400 },
      );
    }

    if (errorMessage === "INVALID_SLOT_PRICE") {
      return NextResponse.json(
        { error: "Prices have changed since you picked this time. Please choose it again." },
        { status: 400 },
      );
    }

    if (errorMessage === "PHONE_REQUIRED") {
      return NextResponse.json(
        { error: "Phone number is required to complete the booking" },
        { status: 400 },
      );
    }

    if (errorMessage === "USER_NOT_FOUND") {
      return NextResponse.json(
        { error: "Logged-in user not found" },
        { status: 404 },
      );
    }

    if (error instanceof PrismaClient.PrismaClientKnownRequestError) {
      return NextResponse.json(
        {
          error: "Failed to create booking",
          details: `Database error ${error.code}: ${error.message}`,
        },
        { status: 500 },
      );
    }

    console.error("BOOKING_CREATE_ERROR", error);

    return NextResponse.json(
      {
        error: "Failed to create booking",
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 500 },
    );
  }
}
