import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const ACCESS_MAX_AGE_SECONDS = 24 * 60 * 60;
const cookieName = (bookingId: string) => `hb_${bookingId}`;

function secret(): string {
  const value = process.env.AUTH_SECRET;
  if (!value) throw new Error("AUTH_SECRET is missing");
  return value;
}

export function signBookingAccess(bookingId: string): string {
  return createHmac("sha256", secret())
    .update(`hotel-booking:${bookingId}`)
    .digest("hex");
}

export function isValidBookingAccess(
  bookingId: string,
  token: string | undefined,
): boolean {
  if (!token) return false;
  const given = Buffer.from(token);
  const expected = Buffer.from(signBookingAccess(bookingId));
  return given.length === expected.length && timingSafeEqual(given, expected);
}

// Call from a server action right after creating a guest booking
export async function grantGuestBookingAccess(bookingId: string) {
  (await cookies()).set(cookieName(bookingId), signBookingAccess(bookingId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: ACCESS_MAX_AGE_SECONDS,
    path: "/",
  });
}

export async function canAccessHotelBooking(
  bookingId: string | undefined,
): Promise<boolean> {
  if (!bookingId) return false;

  const booking = await prisma.hotelBooking.findUnique({
    where: { id: bookingId },
    select: { userId: true },
  });
  if (!booking) return false;

  if (booking.userId) {
    const session = await getServerSession(authOptions);
    return session?.user?.id === booking.userId;
  }
  const token = (await cookies()).get(cookieName(bookingId))?.value;
  return isValidBookingAccess(bookingId, token);
}
