import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { isLedgerOwner } from "@/lib/ledger-auth";
import { BILL_PARTS } from "@/lib/bill-select";
import { LEDGER_FROM, LEDGER_STATUSES, ledgerLines } from "@/lib/ledger-totals";
import { parseDateKey, venueDayRange } from "@/lib/venue-time";

const LEDGER_ORIGIN = "https://ziggy010.github.io";
const MAX_DAYS = 92;

const headers = {
  "Access-Control-Allow-Origin": LEDGER_ORIGIN,
  "Access-Control-Allow-Headers": "authorization",
  "Access-Control-Allow-Methods": "GET",
  "Access-Control-Max-Age": "86400",
  "Cache-Control": "no-store",
  Vary: "Origin",
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers });
}

/** Money received per play date, for the owners' ledger: ?from=2026-12-27&to=2026-12-31. Read only. */
export async function GET(req: Request) {
  const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });
  try {
    if (!(await isLedgerOwner(req.headers.get("authorization")))) return reply({ error: "Unauthorized" }, 401);

    const params = new URL(req.url).searchParams;
    const first = parseDateKey(LEDGER_FROM)!;
    const asked = parseDateKey(params.get("from"));
    const to = parseDateKey(params.get("to"));
    if (!asked || !to || asked > to) return reply({ error: "Choose a valid date range" }, 400);
    if ((to.getTime() - asked.getTime()) / 86_400_000 + 1 > MAX_DAYS) return reply({ error: `Ask for up to ${MAX_DAYS} days` }, 400);
    if (to < first) return reply({ lines: [] });
    const from = asked < first ? first : asked;
    const range = { gte: venueDayRange(from).start, lt: venueDayRange(to).end };

    const [bookings, otherSales] = await Promise.all([
      prisma.booking.findMany({
        where: { bookingDate: range, status: { in: [...LEDGER_STATUSES] }, OR: [{ paymentStatus: "PAID" }, { payments: { some: {} } }] },
        select: { bookingDate: true, ...BILL_PARTS, slots: { select: { activity: true, startHour: true, courtNumber: true, price: true } } },
      }),
      prisma.otherSale.findMany({ where: { saleDate: range }, select: { saleDate: true, amount: true, paymentMethod: true } }),
    ]);
    return reply({ lines: ledgerLines(bookings, otherSales) });
  } catch (error) {
    console.error("LEDGER_TOTALS_ERROR", error);
    return reply({ error: "Failed to read totals" }, 500);
  }
}
