import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// Who may read or change a booking while it is being made (hotel OR flight)?
//  - made while signed in -> only that user
//  - made as a guest      -> only the browser that created it (signed cookie)
// A booking id alone is NOT enough: ids end up in URLs, history and logs.

export type BookingFlow = "hotel" | "flight";

const ACCESS_MAX_AGE_SECONDS = 24 * 60 * 60;
const COOKIE_PREFIX: Record<BookingFlow, string> = {
  hotel: "hb",
  flight: "fb",
};

const cookieName = (flow: BookingFlow, bookingId: string) =>
  `${COOKIE_PREFIX[flow]}_${bookingId}`;

function secret(): string {
  const value = process.env.AUTH_SECRET;
  if (!value) throw new Error("AUTH_SECRET is missing");
  return value;
}

export function signBookingAccess(
  flow: BookingFlow,
  bookingId: string,
): string {
  return createHmac("sha256", secret())
    .update(`${flow}-booking:${bookingId}`)
    .digest("hex");
}

export function isValidBookingAccess(
  flow: BookingFlow,
  bookingId: string,
  token: string | undefined,
): boolean {
  if (!token) return false;
  const given = Buffer.from(token);
  const expected = Buffer.from(signBookingAccess(flow, bookingId));
  return given.length === expected.length && timingSafeEqual(given, expected);
}

// Call from the server action that creates a booking, when nobody is signed in
export async function grantGuestBookingAccess(
  flow: BookingFlow,
  bookingId: string,
) {
  (await cookies()).set(
    cookieName(flow, bookingId),
    signBookingAccess(flow, bookingId),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: ACCESS_MAX_AGE_SECONDS,
      path: "/",
    },
  );
}

async function findOwner(flow: BookingFlow, bookingId: string) {
  return flow === "hotel"
    ? prisma.hotelBooking.findUnique({
        where: { id: bookingId },
        select: { userId: true },
      })
    : prisma.booking.findUnique({
        where: { id: bookingId },
        select: { userId: true },
      });
}

export async function canAccessBooking(
  flow: BookingFlow,
  bookingId: string | undefined | null,
): Promise<boolean> {
  if (!bookingId) return false;

  const booking = await findOwner(flow, bookingId);
  if (!booking) return false;

  if (booking.userId) {
    const session = await getServerSession(authOptions);
    return session?.user?.id === booking.userId;
  }
  const token = (await cookies()).get(cookieName(flow, bookingId))?.value;
  return isValidBookingAccess(flow, bookingId, token);
}

export const canAccessHotelBooking = (id: string | undefined | null) =>
  canAccessBooking("hotel", id);
export const canAccessFlightBooking = (id: string | undefined | null) =>
  canAccessBooking("flight", id);
