import NextAuth, { NextAuthOptions } from "next-auth";
import type { JWT } from "next-auth/jwt";
import GoogleProvider from "next-auth/providers/google";
import CredentialsProvider from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { prisma } from "./prisma";
import bcrypt from "bcrypt";
import { mergeGuestFavourites } from "@/helpers/merge_favourites";
import { cookies } from "next/headers";

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma),

  session: {
    strategy: "jwt",
    // Hard lifespan of the session (30 days)
    maxAge: 30 * 24 * 60 * 60,
    // Active users get the expiry pushed forward at most once every 24h
    updateAge: 24 * 60 * 60,
  },

  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),

    CredentialsProvider({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;

        const user = await prisma.user.findUnique({
          where: { email: credentials.email },
        });

        // No user found, or user is OAuth-only (no password)
        if (!user || !user.password) return null;

        const passwordMatch = await bcrypt.compare(
          credentials.password,
          user.password,
        );
        if (!passwordMatch) return null;

        // Only what the token needs. No name, email or phone.
        return {
          id: user.id,
          image: user.image,
          coverImage: user.coverImage,
        };
      },
    }),
  ],

  callbacks: {
    async jwt({ token, user, trigger }) {
      // First sign-in: stamp the DB user id onto the token
      if (user) {
        token.id = user.id;
      }

      // NextAuth copies name/email into the token by default (Google too).
      // Remove them so personal info never lives in the cookie.
      delete token.name;
      delete token.email;

      // Sessions issued before this change may still carry phoneNo
      delete (token as JWT & { phoneNo?: unknown }).phoneNo;

      // Keep image URLs fresh from the DB on every request
      // Only read the DB when the images can have changed: at sign-in
      // or when the app calls useSession().update()
      if (token.id && (user || trigger === "update")) {
        const dbUser = await prisma.user.findUnique({
          where: { id: token.id },
          select: { image: true, coverImage: true },
        });
        token.picture = dbUser?.image ?? null;
        token.coverImage = dbUser?.coverImage ?? null;
      }

      return token;
    },

    async session({ session, token }) {
      if (token.id && session.user) {
        session.user.id = token.id;
        session.user.coverImage = token.coverImage ?? null;
      }
      return session;
    },
  },

  events: {
    async signIn({ user }) {
      try {
        const guestId = (await cookies()).get("guest_id")?.value;
        if (guestId && user.id) {
          await mergeGuestFavourites(guestId, user.id);
        }
      } catch (err) {
        // never block a login because of favourites
        console.error("Failed to merge guest favourites", err);
      }
    },
  },

  pages: {
    signIn: "/signin",
  },

  secret: process.env.AUTH_SECRET,
};

const handler = NextAuth(authOptions);
export { handler as GET, handler as POST };
