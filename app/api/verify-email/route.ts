import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const token = params.get("token");
  const destination = new URL("/login", process.env.AUTH_URL || req.url);
  // Send people back to the booking they were making, if they came from one.
  const callbackUrl = params.get("callbackUrl");
  if (callbackUrl?.startsWith("/book/") && !callbackUrl.startsWith("//")) {
    destination.searchParams.set("callbackUrl", callbackUrl);
  }
  if (!token || !/^[0-9a-f]{64}$/.test(token)) {
    destination.searchParams.set("verification", "invalid");
    return NextResponse.redirect(destination);
  }
  const tokenHash = createHash("sha256").update(token).digest("hex");
  try {
    const record = await prisma.emailVerificationToken.findUnique({ where: { tokenHash } });
    if (!record) {
      // Tokens are deleted once used, so a missing token is almost always a
      // second tap on a link that already verified the account.
      destination.searchParams.set("verification", "used");
    } else if (record.expiresAt < new Date()) {
      destination.searchParams.set("verification", "expired");
    } else {
      await prisma.$transaction([
        prisma.user.update({ where: { id: record.userId }, data: { emailVerifiedAt: new Date() } }),
        prisma.emailVerificationToken.deleteMany({ where: { userId: record.userId } }),
      ]);
      destination.searchParams.set("verification", "success");
    }
  } catch (error) {
    console.error("EMAIL_VERIFICATION_ERROR", error);
    destination.searchParams.set("verification", "error");
  }
  const response = NextResponse.redirect(destination);
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("Cache-Control", "no-store");
  return response;
}
