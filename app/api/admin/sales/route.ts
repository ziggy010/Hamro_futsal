import { NextResponse } from "next/server";
import { prisma } from "../../../../src/lib/prisma";
import { requireAdmin } from "../../../../src/lib/require-admin";
import { getErrorMessage } from "@/lib/utils/error-message";
import { isUnauthorizedError } from "@/lib/utils/error-message";
import { billOf, paymentsOf } from "@/lib/bill";
import { BILL_PARTS } from "@/lib/bill-select";
import { takingsByMethod } from "@/lib/payment";
import { parseDateKey, venueDayRange, venueToday } from "@/lib/venue-time";

/** One day's sales, by the day the games are played (Nepal time): ?date=2026-12-24, or today. */
export async function GET(req: Request) {
  try {
    await requireAdmin();
    const { searchParams } = new URL(req.url);
    const dateParam = searchParams.get("date");

    const targetDate = parseDateKey(dateParam) ?? venueToday();
    const { start, end } = venueDayRange(targetDate);

    const [bookings, otherSales] = await Promise.all([prisma.booking.findMany({
      // By play date only: payments are often marked paid a day or two late,
      // and that money still belongs to the day of the game.
      where: {
        bookingDate: { gte: start, lt: end },
        status: {
          in: ["PRIVATE_CONFIRMED", "OPEN_CONFIRMED", "OPEN_PENDING_FILL"],
        },
      },
      include: {
        user: { select: { id: true, name: true, phone: true, email: true } },
        slots: true,
        openGame: true,
        items: BILL_PARTS.items,
        payments: BILL_PARTS.payments,
      },
      orderBy: {
        createdAt: "desc",
      },
    }), prisma.otherSale.findMany({
      where: { saleDate: { gte: start, lt: end } },
      orderBy: { createdAt: "desc" },
      select: { id: true, amount: true, paymentMethod: true, note: true },
    })]);

    type BookingItem = (typeof bookings)[number];

    const totalRevenue = bookings.reduce(
      (sum: number, b: BookingItem) => sum + b.totalPrice,
      0,
    );

    const bills = bookings.map(billOf);
    const collectedRevenue = bills.reduce((sum, bill) => sum + bill.paid, 0);
    const itemsRevenue = bills.reduce((sum, bill) => sum + bill.itemsPaid, 0);
    const pendingRevenue = bills.reduce((sum, bill) => sum + bill.due, 0);

    return NextResponse.json({
      success: true,
      totalRevenue,
      // Everything received for games, and the part of it that was for items.
      collectedRevenue,
      itemsRevenue,
      pendingRevenue,
      otherRevenue: otherSales.reduce((sum, sale) => sum + sale.amount, 0),
      // Games and other sales together, to check against the drawer and QR app.
      takings: takingsByMethod([
        ...bookings.flatMap(paymentsOf),
        ...otherSales.map((sale) => ({ amount: sale.amount, method: sale.paymentMethod })),
      ]),
      otherSales,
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
