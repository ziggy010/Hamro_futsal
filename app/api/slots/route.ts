import { NextResponse } from "next/server";
import { auth } from "../../../auth";
import { prisma } from "../../../src/lib/prisma";
import { parseDateKey, venueToday } from "@/lib/venue-time";
import { hourlyPrices } from "@/lib/pricing";
import { getPriceSettings } from "@/lib/price-settings";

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
    const session = await auth();
    const isAdmin =
      !!session?.user && (session.user as { role?: string }).role === "admin";
    const { searchParams } = new URL(req.url);
    const dateParam = searchParams.get("date");
    const activity = getActivity(searchParams.get("activity"));
    const courtNumber = getCourtNumber(searchParams.get("court"), activity);

    const targetDate = parseDateKey(dateParam) ?? venueToday();
    // Load prices alongside availability instead of after it.
    const pricesPromise = getPriceSettings();

    const bookingSlots = await prisma.bookingSlot.findMany({
      where: {
        slotDate: targetDate,
        activity,
        courtNumber,
        booking: {
          status: {
            in: ["PRIVATE_CONFIRMED", "OPEN_PENDING_FILL", "OPEN_CONFIRMED"],
          },
        },
      },
      select: {
        id: true,
        slotDate: true,
        startHour: true,
        endHour: true,
        price: true,
        booking: isAdmin ? {
          select: { id: true, customerName: true, customerPhone: true },
        } : false,
      },
      orderBy: {
        startHour: "asc",
      },
    });

    const blockedSlots = await prisma.slotBlock.findMany({
      where: {
        blockDate: targetDate,
        activity,
        courtNumber,
      },
      select: isAdmin
        ? { id: true, blockDate: true, startHour: true, endHour: true, reason: true, note: true }
        : { startHour: true, endHour: true },
      orderBy: {
        startHour: "asc",
      },
    });

    return NextResponse.json({
      success: true,
      date: targetDate,
      bookingSlots,
      blockedSlots,
      activity,
      courtNumber,
      // NPR for each one-hour slot, keyed by its start hour.
      prices: hourlyPrices(await pricesPromise, activity),
    });
  } catch (error: unknown) {
    console.error("GET_SLOTS_ERROR", error);

    return NextResponse.json(
      {
        error: "Availability is temporarily unavailable. Please try again shortly.",
      },
      { status: 503, headers: { "Retry-After": "30" } },
    );
  }
}
