import { NextResponse } from "next/server";
import { hash } from "bcryptjs";
import { prisma } from "@/src/lib/prisma";
import { checkResetToken, parseResetToken } from "@/lib/password-reset";
import { clientIp, rateLimited } from "@/lib/rate-limit";

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as { token?: string; password?: string };
    const token = body.token || "";
    const password = body.password || "";
    if (await rateLimited(`reset:ip:${clientIp(req)}`, 20, 60 * 60_000)) {
      return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
    }
    if (password.length < 6) {
      return NextResponse.json({ error: "Password must be at least 6 characters" }, { status: 400 });
    }

    const parsed = parseResetToken(token);
    const user = parsed
      ? await prisma.user.findUnique({ where: { id: parsed.userId }, select: { id: true, passwordHash: true } })
      : null;
    const result = user ? checkResetToken(token, user) : "invalid";
    if (result === "expired") {
      return NextResponse.json({ error: "This reset link has expired. Request a new one." }, { status: 400 });
    }
    if (result !== "ok" || !user) {
      return NextResponse.json({ error: "This reset link is invalid or was already used. Request a new one." }, { status: 400 });
    }

    // Opening the link proves they own the email, so verify it too.
    const existing = await prisma.user.findUnique({ where: { id: user.id }, select: { emailVerifiedAt: true } });
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: await hash(password, 10),
        ...(existing?.emailVerifiedAt ? {} : { emailVerifiedAt: new Date() }),
      },
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("RESET_PASSWORD_ERROR", error);
    return NextResponse.json({ error: "Couldn't reset the password. Please try again." }, { status: 500 });
  }
}
