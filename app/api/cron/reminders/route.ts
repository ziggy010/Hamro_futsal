import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { emailConfigured, reminderEmail, sendEmailBatch } from "@/lib/email";
import { parseDateKey, venueDateKey, venueDayRange } from "@/lib/venue-time";

// Runs once a day (vercel.json, about 8 PM Nepal time) and emails everyone
// with a game tomorrow. Vercel calls it with "Authorization: Bearer
// <CRON_SECRET>"; anything else is refused.
export const maxDuration = 60;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!emailConfigured()) {
    return NextResponse.json({ error: "Email is not configured" }, { status: 503 });
  }

  const tomorrowKey = venueDateKey(new Date(Date.now() + 24 * 60 * 60_000));
  const { start, end } = venueDayRange(parseDateKey(tomorrowKey)!);

  const bookings = await prisma.booking.findMany({
    where: {
      bookingDate: { gte: start, lt: end },
      status: { in: ["PRIVATE_CONFIRMED", "OPEN_CONFIRMED", "OPEN_PENDING_FILL"] },
      user: { email: { not: null }, emailVerifiedAt: { not: null } },
    },
    select: {
      id: true,
      bookingDate: true,
      totalPrice: true,
      user: { select: { name: true, email: true } },
      slots: { select: { startHour: true, endHour: true, activity: true, courtNumber: true } },
    },
  });

  const emails = bookings
    .filter((booking) => booking.user?.email && booking.slots.length > 0)
    .map((booking) => ({
      to: booking.user!.email!,
      subject: "Reminder: your game at Strike Yard tomorrow",
      message: reminderEmail(booking),
    }));

  // Resend takes 100 per batch; the idempotency key stops a retried run from
  // sending the same reminders twice.
  for (let i = 0; i < emails.length; i += 100) {
    await sendEmailBatch(emails.slice(i, i + 100), `reminders-${tomorrowKey}-${i / 100}`);
  }

  return NextResponse.json({ date: tomorrowKey, sent: emails.length });
}
