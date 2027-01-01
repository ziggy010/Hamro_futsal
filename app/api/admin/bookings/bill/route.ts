import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/prisma";
import { requireAdmin } from "@/src/lib/require-admin";
import { isUnauthorizedError } from "@/lib/utils/error-message";
import { billOf, findItem, OLD_PAYMENT, parseBillChange, settledFields, type BillChange } from "@/lib/bill";
import { BILL_SELECT } from "@/lib/bill-select";

class BillError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

const readBill = (db: Prisma.TransactionClient, id: string) => db.booking.findUnique({ where: { id }, select: BILL_SELECT });

/** One booking's latest bill: ?bookingId=... */
export async function GET(req: Request) {
  try {
    await requireAdmin();
    const bill = await readBill(prisma, new URL(req.url).searchParams.get("bookingId") ?? "");
    if (!bill) return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    return NextResponse.json({ bill });
  } catch (error) {
    return failed(error);
  }
}

/** Adds or removes an item, or records, corrects or removes a payment. Returns the new bill. */
export async function POST(req: Request) {
  try {
    await requireAdmin();
    const parsed = parseBillChange(await req.json().catch(() => null));
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const { bookingId, change } = parsed;
    const result = await prisma.$transaction((tx) => changeBill(tx, bookingId, change), { timeout: 15_000, maxWait: 10_000 });
    if (result.stale) {
      return NextResponse.json({ error: "This bill just changed. Check the new amount, then save again.", bill: result.bill }, { status: 409 });
    }
    return NextResponse.json({ bill: result.bill });
  } catch (error) {
    return failed(error);
  }
}

async function changeBill(tx: Prisma.TransactionClient, bookingId: string, change: BillChange) {
  // One change at a time per booking, so two phones can't overwrite each other.
  await tx.$queryRaw`SELECT "id" FROM "Booking" WHERE "id" = ${bookingId} FOR UPDATE`;
  const before = await readBill(tx, bookingId);
  if (!before) throw new BillError("Booking not found", 404);
  if (before.status === "CANCELLED" || before.status === "OPEN_EXPIRED") throw new BillError("This booking is no longer active");

  const bill = billOf(before);
  if ("seen" in change && (change.seen.total !== bill.total || change.seen.paid !== bill.paid)) return { stale: true, bill: before };

  // Give a payment saved on the booking itself its own row before changing the bill.
  let oldPaymentId = "";
  if (before.paymentStatus === "PAID" && !before.payments.length) {
    for (const { amount, method } of bill.payments) {
      oldPaymentId = (await tx.bookingPayment.create({ data: { bookingId, amount, method, createdAt: before.paidAt ?? undefined } })).id;
    }
  }
  let discount = bill.discount;
  let note = before.paymentNote;
  const afterDiscount = (paid: number) => Math.max(0, bill.total - paid);

  if (change.action === "item") {
    const where = { bookingId_itemId: { bookingId, itemId: change.itemId } };
    const current = before.items.find((item) => item.itemId === change.itemId);
    if (change.change === 1) {
      const item = findItem(change.itemId);
      if (current) {
        if (current.quantity >= 999) throw new BillError("That's the most you can add");
        await tx.bookingItem.update({ where, data: { quantity: { increment: 1 } } });
      } else {
        if (!item) throw new BillError("That item is no longer sold. Refresh the page.");
        await tx.bookingItem.create({ data: { bookingId, itemId: item.id, name: item.name, price: item.price, quantity: 1 } });
      }
    } else if (current) {
      if (current.quantity > 1) await tx.bookingItem.update({ where, data: { quantity: { decrement: 1 } } });
      else await tx.bookingItem.delete({ where });
    }
  } else if (change.action === "no-discount") {
    discount = 0;
  } else if (change.action === "pay") {
    if (change.amount > 0) await tx.bookingPayment.create({ data: { bookingId, amount: change.amount, method: change.method } });
    if (change.rest === "discount") discount = afterDiscount(bill.paid + change.amount);
    note = change.note;
  } else {
    const payment = bill.payments.find((p) => p.id === change.paymentId);
    if (!payment) throw new BillError("That payment was already removed. Refresh the page.", 409);
    const id = payment.id === OLD_PAYMENT ? oldPaymentId : payment.id;
    if (change.action === "remove") {
      await tx.bookingPayment.delete({ where: { id } });
      discount = 0;
      if (bill.payments.length === 1) note = null;
    } else {
      await tx.bookingPayment.update({ where: { id }, data: { amount: change.amount, method: change.method } });
      discount = change.rest === "discount" ? afterDiscount(bill.paid - payment.amount + change.amount) : 0;
      note = change.note;
    }
  }

  const changed = (await readBill(tx, bookingId))!;
  const updated = await tx.booking.update({
    where: { id: bookingId },
    data: { discount, paymentNote: note, ...settledFields({ ...changed, discount }, new Date()) },
    select: BILL_SELECT,
  });
  return { stale: false, bill: updated };
}

function failed(error: unknown) {
  if (isUnauthorizedError(error)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (error instanceof BillError) return NextResponse.json({ error: error.message }, { status: error.status });
  console.error("BOOKING_BILL_ERROR", error);
  return NextResponse.json({ error: "Couldn't save the bill. Please try again." }, { status: 500 });
}
