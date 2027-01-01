import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { requireAdmin } from "@/src/lib/require-admin";
import { isUnauthorizedError } from "@/lib/utils/error-message";
import { toCsv } from "@/lib/csv";
import { billOf, itemsLabel } from "@/lib/bill";
import { BILL_PARTS } from "@/lib/bill-select";
import { PAYMENT_METHOD_LABEL, takingsByMethod } from "@/lib/payment";
import { parseDateKey, storedDateKey, venueDateKey, venueDayRange } from "@/lib/venue-time";

const MAX_DAYS = 366;

function hour12(hour: number) {
  return `${hour % 12 === 0 ? 12 : hour % 12}:00 ${hour >= 12 && hour < 24 ? "PM" : "AM"}`;
}

const STATUS: Record<string, string> = {
  PRIVATE_CONFIRMED: "Confirmed",
  OPEN_PENDING_FILL: "Open game, filling",
  OPEN_CONFIRMED: "Open game, confirmed",
  OPEN_EXPIRED: "Open game, expired",
  CANCELLED: "Cancelled",
  NO_SHOW: "No-show",
};

/** Bookings by play date, then other sales, as a CSV file: /api/admin/export?from=2026-12-01&to=2026-12-31 */
export async function GET(req: Request) {
  try {
    await requireAdmin();
    const params = new URL(req.url).searchParams;
    const from = parseDateKey(params.get("from"));
    const to = parseDateKey(params.get("to"));
    if (!from || !to || from > to) {
      return NextResponse.json({ error: "Choose a valid date range" }, { status: 400 });
    }
    if ((to.getTime() - from.getTime()) / 86_400_000 + 1 > MAX_DAYS) {
      return NextResponse.json({ error: `Export up to ${MAX_DAYS} days at a time` }, { status: 400 });
    }

    const otherSales = await prisma.otherSale.findMany({
      where: { saleDate: { gte: venueDayRange(from).start, lt: venueDayRange(to).end } },
      orderBy: [{ saleDate: "asc" }, { createdAt: "asc" }],
    });
    const bookings = await prisma.booking.findMany({
      where: { bookingDate: { gte: venueDayRange(from).start, lt: venueDayRange(to).end } },
      orderBy: [{ bookingDate: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        bookingDate: true,
        customerName: true,
        customerPhone: true,
        status: true,
        ...BILL_PARTS,
        paymentNote: true,
        paidAt: true,
        createdAt: true,
        seriesId: true,
        user: { select: { email: true } },
        slots: { select: { startHour: true, endHour: true, activity: true, courtNumber: true } },
      },
    });

    const rows: unknown[][] = [[
      "Booking ref", "Play date", "Start", "End", "Hours", "Activity", "Court", "Customer", "Phone", "Email",
      "Status", "Payment", "Court price (NPR)", "Paid (NPR)", "Paid by", "Paid at (Nepal)", "Booked at (Nepal)", "Weekly series", "Payment note",
      "Items", "Items (NPR)", "Paid cash (NPR)", "Paid QR (NPR)",
    ]];
    const nepalTime = (date: Date | null) =>
      date ? date.toLocaleString("en-GB", { timeZone: "Asia/Kathmandu", dateStyle: "short", timeStyle: "short" }) : "";

    for (const b of bookings) {
      const slots = [...b.slots].sort((a, c) => a.startHour - c.startHour);
      const first = slots[0];
      const last = slots[slots.length - 1];
      const bill = billOf(b);
      const takings = takingsByMethod(bill.payments);
      const pickleball = first?.activity === "PICKLEBALL";
      rows.push([
        b.id.slice(-8).toUpperCase(),
        storedDateKey(b.bookingDate),
        first ? hour12(first.startHour) : "",
        last ? hour12(last.endHour) : "",
        slots.reduce((sum, s) => sum + (s.endHour - s.startHour), 0),
        pickleball ? "Pickleball" : "Futsal",
        pickleball ? first.courtNumber : "",
        b.customerName,
        b.customerPhone ?? "",
        b.user?.email ?? "",
        STATUS[b.status] ?? b.status,
        b.paymentStatus === "PAID" ? "Paid" : bill.paid > 0 ? "Part paid" : "Unpaid",
        b.totalPrice,
        b.paymentStatus === "PAID" || bill.paid > 0 ? bill.paid : "",
        [takings.cash && "Cash", takings.qr && "QR"].filter(Boolean).join(" + "),
        nepalTime(b.paidAt),
        nepalTime(b.createdAt),
        b.seriesId ? "Yes" : "",
        b.paymentNote ?? "",
        itemsLabel(b.items),
        bill.items || "",
        takings.cash || "",
        takings.qr || "",
      ]);
    }

    // Same columns as the bookings, with the game details left empty.
    for (const sale of otherSales) {
      rows.push([
        sale.id.slice(-8).toUpperCase(), storedDateKey(sale.saleDate), "", "", "", "Other sale", "", "", "", "",
        "", "Paid", sale.amount, sale.amount, PAYMENT_METHOD_LABEL[sale.paymentMethod], nepalTime(sale.createdAt), "", "",
        sale.note ?? "", "", "", sale.paymentMethod === "CASH" ? sale.amount : "", sale.paymentMethod === "QR" ? sale.amount : "",
      ]);
    }

    const name = `strike-yard-bookings-${venueDateKey(from)}-to-${venueDateKey(to)}.csv`;
    return new NextResponse(toCsv(rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (isUnauthorizedError(error)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    console.error("EXPORT_BOOKINGS_ERROR", error);
    return NextResponse.json({ error: "Failed to export bookings" }, { status: 500 });
  }
}
