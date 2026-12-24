import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { requireAdmin } from "@/src/lib/require-admin";
import { Prisma } from "@prisma/client";
import { isUnauthorizedError } from "@/lib/utils/error-message";
import { digitsOf } from "@/lib/walkin-import";
import { parseCustomerInput } from "@/lib/customer-input";

/**
 * Deletes a customer account. Their bookings stay (with the name and phone
 * saved on each booking) so sales history is unchanged; they just lose the
 * account and can no longer sign in. Their phone is also kept off the walk-in
 * list, or those bookings would bring them straight back.
 */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const { id } = await params;
    const user = await prisma.user.findUnique({
      where: { id },
      select: { role: true, phone: true, bookings: { select: { customerPhone: true } } },
    });
    if (!user || user.role !== "USER") {
      return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    }
    const phones = new Set([user.phone, ...user.bookings.map((b) => b.customerPhone)].map((p) => digitsOf(p ?? "")).filter(Boolean));
    await prisma.$transaction([
      prisma.hiddenWalkin.createMany({ data: [...phones].map((phone) => ({ phone })), skipDuplicates: true }),
      prisma.user.delete({ where: { id } }),
    ]);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (isUnauthorizedError(error)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    console.error("CUSTOMER_DELETE_ERROR", error);
    return NextResponse.json({ error: "Failed to delete customer" }, { status: 500 });
  }
}

/** Updates a customer's name, phone and email. Past bookings keep the details they were made with. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const { id } = await params;
    const parsed = parseCustomerInput(await req.json().catch(() => null));
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const { name, phone, email } = parsed.value;

    const user = await prisma.user.findUnique({ where: { id }, select: { role: true, email: true, emailVerifiedAt: true } });
    if (!user || user.role !== "USER") {
      return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    }
    const clash = await prisma.user.findFirst({
      where: { id: { not: id }, OR: [{ phone }, ...(email ? [{ email }] : [])] },
      select: { name: true, phone: true },
    });
    if (clash) {
      return NextResponse.json(
        { error: clash.phone === phone ? `${clash.name} already uses this phone number` : "Another account already uses this email" },
        { status: 409 },
      );
    }

    const customer = await prisma.user.update({
      where: { id },
      data: {
        name,
        phone,
        email,
        // A changed email hasn't been verified by its owner.
        ...(email !== user.email ? { emailVerifiedAt: null } : {}),
      },
      select: { id: true, name: true, phone: true, email: true },
    });
    return NextResponse.json({ success: true, customer });
  } catch (error) {
    if (isUnauthorizedError(error)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "That phone or email is already in use" }, { status: 409 });
    }
    console.error("CUSTOMER_UPDATE_ERROR", error);
    return NextResponse.json({ error: "Failed to update customer" }, { status: 500 });
  }
}
