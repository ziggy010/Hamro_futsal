import { NextResponse } from "next/server";
import { prisma } from "../../../../src/lib/prisma";
import { requireAdmin } from "../../../../src/lib/require-admin";
import { Prisma } from "@prisma/client";
import {
  getErrorMessage,
  isUnauthorizedError,
} from "@/lib/utils/error-message";
import { parseCustomerInput } from "@/lib/customer-input";

const countedStatuses = [
  "PRIVATE_CONFIRMED",
  "OPEN_PENDING_FILL",
  "OPEN_CONFIRMED",
] as const;

export async function GET() {
  try {
    await requireAdmin();

    const users = await prisma.user.findMany({
      where: { role: "USER" },
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        createdAt: true,
        _count: {
          select: { bookings: { where: { status: "NO_SHOW" } } },
        },
        bookings: {
          where: { status: { in: [...countedStatuses] } },
          select: {
            id: true,
            bookingDate: true,
            paymentStatus: true,
            paidAmount: true,
            totalPrice: true,
            slots: {
              select: { activity: true },
            },
          },
        },
      },
    });

    const customers = users
      .map((user) => {
        const paidBookings = user.bookings.filter(
          (booking) => booking.paymentStatus === "PAID",
        );
        const lifetimeSpend = paidBookings.reduce(
          (sum, booking) => sum + (booking.paidAmount ?? booking.totalPrice),
          0,
        );
        const lastBookingAt = user.bookings.reduce<Date | null>(
          (latest, booking) =>
            !latest || booking.bookingDate > latest ? booking.bookingDate : latest,
          null,
        );
        const activityCounts = user.bookings.flatMap((booking) => booking.slots).reduce(
          (counts, slot) => {
            counts[slot.activity] += 1;
            return counts;
          },
          { FUTSAL: 0, PICKLEBALL: 0 },
        );

        return {
          id: user.id,
          name: user.name,
          phone: user.phone,
          email: user.email,
          createdAt: user.createdAt,
          bookingCount: user.bookings.length,
          noShowCount: user._count.bookings,
          paidBookingCount: paidBookings.length,
          lifetimeSpend,
          lastBookingAt,
          favoriteActivity:
            activityCounts.PICKLEBALL > activityCounts.FUTSAL
              ? "PICKLEBALL"
              : activityCounts.FUTSAL > 0
                ? "FUTSAL"
                : null,
        };
      })
      .sort(
        (a, b) =>
          b.lifetimeSpend - a.lifetimeSpend ||
          b.bookingCount - a.bookingCount ||
          a.name.localeCompare(b.name),
      );

    return NextResponse.json({
      success: true,
      customers,
      summary: {
        totalCustomers: customers.length,
        returningCustomers: customers.filter((customer) => customer.bookingCount > 1)
          .length,
        repeatNoShowCustomers: customers.filter((customer) => customer.noShowCount >= 2)
          .length,
        totalBookings: customers.reduce(
          (sum, customer) => sum + customer.bookingCount,
          0,
        ),
        lifetimeRevenue: customers.reduce(
          (sum, customer) => sum + customer.lifetimeSpend,
          0,
        ),
      },
    });
  } catch (error: unknown) {
    if (isUnauthorizedError(error)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    return NextResponse.json(
      {
        error: "Failed to fetch customers",
        details: getErrorMessage(error),
      },
      { status: 500 },
    );
  }
}

/** Adds a customer without a password; signing up later with the same phone or email claims it. */
export async function POST(req: Request) {
  try {
    await requireAdmin();
    const parsed = parseCustomerInput(await req.json().catch(() => null));
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const { name, phone, email } = parsed.value;

    const existing = await prisma.user.findFirst({
      where: { OR: [{ phone }, ...(email ? [{ email }] : [])] },
      select: { phone: true, name: true },
    });
    if (existing) {
      return NextResponse.json(
        { error: existing.phone === phone ? `${existing.name} already uses this phone number` : "Another account already uses this email" },
        { status: 409 },
      );
    }

    // Link earlier walk-in bookings made with this phone, so their history shows.
    const customer = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({ data: { name, phone, email }, select: { id: true, name: true } });
      await tx.booking.updateMany({ where: { userId: null, customerPhone: phone }, data: { userId: user.id } });
      return user;
    });
    return NextResponse.json({ success: true, customer }, { status: 201 });
  } catch (error: unknown) {
    if (isUnauthorizedError(error)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "That phone or email is already in use" }, { status: 409 });
    }
    console.error("CUSTOMER_CREATE_ERROR", error);
    return NextResponse.json({ error: "Failed to add customer" }, { status: 500 });
  }
}
