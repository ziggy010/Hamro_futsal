import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
import { prisma } from "./src/lib/prisma";
import { clientIp, rateLimited } from "./lib/rate-limit";
import { SESSION_MAX_AGE, sessionExpired } from "./lib/session-policy";

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  secret: process.env.AUTH_SECRET,
  session: {
    strategy: "jwt",
    maxAge: SESSION_MAX_AGE,
  },
  providers: [
    Credentials({
      credentials: {
        email: {},
        password: {},
      },

      async authorize(credentials, request) {
        const email = credentials?.email as string | undefined;
        const password = credentials?.password as string | undefined;

        if (!email || !password) return null;
        const normalizedEmail = email.trim().toLowerCase();
        if (await rateLimited(`login:ip:${clientIp(request)}`, 30, 15 * 60_000) ||
            await rateLimited(`login:email:${normalizedEmail}`, 10, 15 * 60_000)) return null;

        // ADMIN LOGIN (keep this first)
        if (
          normalizedEmail === process.env.ADMIN_EMAIL?.toLowerCase() &&
          password === process.env.ADMIN_PASSWORD
        ) {
          return {
            id: "admin",
            name: "Admin",
            email,
            role: "admin",
          };
        }

        // USER LOGIN
        const user = await prisma.user.findUnique({
          where: { email: normalizedEmail },
        });

        if (!user || !user.passwordHash || !user.emailVerifiedAt) return null;

        const isValid = await compare(password, user.passwordHash);

        if (!isValid) return null;

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role === "ADMIN" ? "admin" : "user",
        };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user, trigger, session }) {
      if (user) {
        token.name = user.name;
        token.email = user.email;
        token.role = (user as { role?: string }).role;
      } else if (sessionExpired(token)) {
        return null;
      }

      if (trigger === "update") {
        const updatedSession = session as
          | {
              name?: string;
            }
          | undefined;

        if (updatedSession?.name) {
          token.name = updatedSession.name;
        }
      }

      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.name = typeof token.name === "string" ? token.name : "";
        session.user.email =
          typeof token.email === "string" ? token.email : session.user.email;
        (session.user as { role?: string }).role = token.role as
          | string
          | undefined;
      }
      return session;
    },
  },
  pages: {
    signIn: "/login",
  },
});
