import { Prisma } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type { HistoryWhen } from "@/types/account_type";

const flightInclude = {
  flightOffer: {
    include: {
      segments: {
        where: { slice_index: 0 }, // outbound only
        orderBy: { departure_time: "asc" },
        include: {
          departure_airports: true,
          arrival_airports: true,
          marketingCarrier: true,
          legs: {
            orderBy: { departure_time: "asc" },
            include: { departure_gate: true },
          },
        },
      },
    },
  },
  seats: { orderBy: { seat_number: "asc" } },
} satisfies Prisma.BookingInclude;

export const flightTicketInclude = {
  passengers: {
    orderBy: { passenger_index: "asc" },
    include: { seat: true },
  },
  flightOffer: {
    include: {
      price_breakdown: true,
      branded_fareinfo: true,
      segments: {
        orderBy: [{ slice_index: "asc" }, { departure_time: "asc" }],
        include: {
          departure_airports: true,
          arrival_airports: true,
          marketingCarrier: true,
          flight_info: true,
          legs: {
            orderBy: { departure_time: "asc" },
            include: { departure_gate: true, arrival_gate: true },
          },
        },
      },
    },
  },
} satisfies Prisma.BookingInclude;

export type FlightTicketBooking = Prisma.BookingGetPayload<{
  include: typeof flightTicketInclude;
}>;

export type FlightHistoryItem = Prisma.BookingGetPayload<{
  include: typeof flightInclude;
}>;

export const stayInclude = {
  guests: { orderBy: { guest_index: "asc" } },
  booking_rooms: {
    orderBy: { checkin_time: "asc" },
    include: {
      room: {
        include: {
          hotel: {
            include: { rules: { take: 1, orderBy: { id: "asc" } } },
          },
          price_breakdown: {
            select: {
              total_amount: true
            }
          },
        },
      },
    },
  },
} satisfies Prisma.HotelBookingInclude;

export type StayHistoryItem = Prisma.HotelBookingGetPayload<{
  include: typeof stayInclude;
}>;

export const getFlightHistory = async (
  userId: string,
  when: HistoryWhen,
): Promise<FlightHistoryItem[]> => {
  const now = new Date();
  const upcoming = when === "upcoming";

  const rows = await prisma.booking.findMany({
    where: {
      userId,
      status: "CONFIRMED",
      flightOffer: {
        segments: {
          some: {
            slice_index: 0,
            departure_time: upcoming ? { gte: now } : { lt: now },
          },
        },
      },
    },
    include: flightInclude,
    orderBy: { created_at: "desc" },
  });

  const departure = (b: FlightHistoryItem) =>
    b.flightOffer.segments[0]?.departure_time.getTime() ?? 0;

  return rows.sort((a, b) =>
    upcoming ? departure(a) - departure(b) : departure(b) - departure(a),
  );
};

export const getStayHistory = async (
  userId: string,
  when: HistoryWhen,
): Promise<StayHistoryItem[]> => {
  const now = new Date();
  const upcoming = when === "upcoming";

  const rows = await prisma.hotelBooking.findMany({
    where: {
      userId,
      status: upcoming ? "CONFIRMED" : { in: ["CONFIRMED", "COMPLETED"] },
      booking_rooms: {
        some: { checkout_time: upcoming ? { gte: now } : { lt: now } },
      },
    },
    include: stayInclude,
    orderBy: { created_at: "desc" },
  });

  const checkIn = (b: StayHistoryItem) =>
    b.booking_rooms[0]?.checkin_time.getTime() ?? 0;

  return rows.sort((a, b) =>
    upcoming ? checkIn(a) - checkIn(b) : checkIn(b) - checkIn(a),
  );
};
