import type { PrismaClient } from "@prisma/client";

// Turns walk-in bookings (made by the venue, not linked to an account) into
// saved customers: one per phone number, named after their latest booking.

export type GuestBooking = { customerName: string; customerPhone: string | null; createdAt: Date };
export type ExistingUser = { id: string; phone: string | null };

export type WalkinPlan = {
  /** New customers to create, with every phone spelling their bookings used. */
  create: { digits: string; lastBookedAt: Date; name: string; phone: string; phoneVariants: string[]; bookings: number }[];
  /** Walk-in bookings whose phone already belongs to a saved customer. */
  link: { userId: string; phoneVariants: string[]; bookings: number }[];
  skipped: number;
};

export const digitsOf = (phone: string) => phone.replace(/\D/g, "");

/** "raki" -> "Raki"; names typed with any capitals are left as they are. */
export function tidyName(name: string) {
  const trimmed = name.trim().replace(/\s+/g, " ");
  if (trimmed !== trimmed.toLowerCase()) return trimmed;
  return trimmed.replace(/(^|[\s/-])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());
}

export function planWalkinImport(bookings: GuestBooking[], users: ExistingUser[], hidden: ReadonlySet<string> = new Set()): WalkinPlan {
  const userByDigits = new Map<string, string>();
  for (const user of users) if (user.phone) userByDigits.set(digitsOf(user.phone), user.id);

  const groups = new Map<string, GuestBooking[]>();
  let skipped = 0;
  for (const booking of bookings) {
    const phone = booking.customerPhone?.trim() ?? "";
    const digits = digitsOf(phone);
    if (digits.length < 7 || digits.length > 15 || !booking.customerName.trim()) {
      skipped += 1;
      continue;
    }
    const group = groups.get(digits) ?? [];
    group.push(booking);
    groups.set(digits, group);
  }

  const plan: WalkinPlan = { create: [], link: [], skipped };
  for (const [digits, group] of groups) {
    const latest = group.reduce((a, b) => (b.createdAt > a.createdAt ? b : a));
    const phoneVariants = [...new Set(group.map((b) => b.customerPhone!))];
    const existing = userByDigits.get(digits);
    if (existing) {
      plan.link.push({ userId: existing, phoneVariants, bookings: group.length });
    } else if (!hidden.has(digits)) {
      plan.create.push({
        digits,
        lastBookedAt: latest.createdAt,
        name: tidyName(latest.customerName),
        phone: latest.customerPhone!.trim(),
        phoneVariants,
        bookings: group.length,
      });
    }
  }
  plan.create.sort((a, b) => a.name.localeCompare(b.name));
  return plan;
}

/** Walk-ins still to be saved, leaving out the ones the admin deleted. */
export async function loadWalkinPlan(db: PrismaClient) {
  const [bookings, users, hidden] = await Promise.all([
    db.booking.findMany({ where: { userId: null }, select: { customerName: true, customerPhone: true, createdAt: true } }),
    db.user.findMany({ select: { id: true, phone: true } }),
    db.hiddenWalkin.findMany({ select: { phone: true } }),
  ]);
  return planWalkinImport(bookings, users, new Set(hidden.map((h) => h.phone)));
}

/** Saves the chosen walk-ins (by phone digits) as customers and links their bookings, all or nothing. */
export async function addWalkins(db: PrismaClient, phones: string[]) {
  const plan = await loadWalkinPlan(db);
  const chosen = plan.create.filter((item) => phones.includes(item.digits));
  return db.$transaction(async (tx) => {
    let linked = 0;
    for (const item of chosen) {
      const user = await tx.user.create({ data: { name: item.name, phone: item.phone }, select: { id: true } });
      linked += (await tx.booking.updateMany({ where: { userId: null, customerPhone: { in: item.phoneVariants } }, data: { userId: user.id } })).count;
    }
    // Also tidy up bookings whose phone already belongs to a saved customer.
    for (const item of plan.link) {
      linked += (await tx.booking.updateMany({ where: { userId: null, customerPhone: { in: item.phoneVariants } }, data: { userId: item.userId } })).count;
    }
    return { created: chosen.length, linkedBookings: linked };
  }, { timeout: 60000 });
}

/** Takes the chosen walk-ins off the list for good. Their bookings aren't touched. */
export async function hideWalkins(db: PrismaClient, phones: string[]) {
  const plan = await loadWalkinPlan(db);
  const chosen = plan.create.filter((item) => phones.includes(item.digits));
  await db.hiddenWalkin.createMany({ data: chosen.map((item) => ({ phone: item.digits })), skipDuplicates: true });
  return chosen.length;
}
