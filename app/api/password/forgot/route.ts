import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { emailConfigured, passwordResetEmail, sendEmail } from "@/lib/email";
import { createResetToken } from "@/lib/password-reset";
import { clientIp, rateLimited } from "@/lib/rate-limit";

// Always answers the same way, so it can't be used to find out who has an
// account.
const SENT = { ok: true };

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as { email?: string };
    const email = body.email?.trim().toLowerCase() || "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Please enter a valid email address" }, { status: 400 });
    }
    if (!emailConfigured()) {
      return NextResponse.json({ error: "Password reset is temporarily unavailable" }, { status: 503 });
    }
    if (await rateLimited(`forgot:ip:${clientIp(req)}`, 10, 60 * 60_000) ||
        await rateLimited(`forgot:email:${email}`, 3, 60 * 60_000)) {
      return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
    }

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, passwordHash: true },
    });
    if (user?.passwordHash) {
      const url = new URL("/reset-password", process.env.AUTH_URL || req.url);
      url.searchParams.set("token", createResetToken(user));
      await sendEmail(email, "Reset your Strike Yard password", passwordResetEmail(url.toString()));
    }
    return NextResponse.json(SENT);
  } catch (error) {
    console.error("FORGOT_PASSWORD_ERROR", error);
    return NextResponse.json({ error: "Couldn't send the reset email. Please try again." }, { status: 500 });
  }
}
