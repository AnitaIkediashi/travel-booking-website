/** @jest-environment node */
import { getBookingTotal } from "@/lib/booking_total";
import { prisma } from "@/lib/prisma";

jest.mock("@/lib/prisma", () => ({
  prisma: { booking: { findUnique: jest.fn() }, hotelBooking: { findUnique: jest.fn() } },
}));

const flightFind = jest.mocked(prisma.booking.findUnique);
const hotelFind = jest.mocked(prisma.hotelBooking.findUnique);
const dec = (n: number) => ({ toNumber: () => n });
const future = () => new Date(Date.now() + 60_000);
const past = () => new Date(Date.now() - 60_000);

const flight = (over: object = {}) => ({
  status: "IN_PROGRESS",
  hold_expires_at: future(),
  adults: 2,
  children: 1,
  infants: 0,
  passengers: [{ id: "1" }, { id: "2" }, { id: "3" }],
  seats: [{ extra_fee: 10 }, { extra_fee: 0 }],
  flightOffer: {
    price_breakdown: { currency: { code: "USD" } },
    traveler_price: [
      { passenger_type: "ADULT", total_per_pax: dec(100.1) },
      { passenger_type: "CHILD", total_per_pax: dec(50.2) },
    ],
  },
  ...over,
});
const hotel = (over: object = {}) => ({
  status: "IN_PROGRESS",
  hold_expires_at: future(),
  room_fee_total: dec(199.99),
  currency_code: "USD",
  ...over,
});

const mockFlight = (v: object | null) => flightFind.mockResolvedValue(v as never);
const mockHotel = (v: object | null) => hotelFind.mockResolvedValue(v as never);

it("totals fares per passenger type plus seat fees", async () => {
  mockFlight(flight());
  await expect(getBookingTotal("flight", "b")).resolves.toEqual({
    fareCents: 25040,
    seatCents: 1000,
    amountCents: 26040,
    currency: "usd",
  });
});

it.each<[string, object | null, string]>([
  ["missing booking", null, "Booking not found"],
  ["confirmed booking", flight({ status: "CONFIRMED" }), "Booking not payable"],
  ["expired hold", flight({ hold_expires_at: past() }), "Hold expired"],
  ["missing passenger", flight({ passengers: [{ id: "1" }] }), "Passenger count mismatch"],
])("flight rejects a %s", async (_label, value, message) => {
  mockFlight(value);
  await expect(getBookingTotal("flight", "b")).rejects.toThrow(message);
});

it("returns the hotel room total in cents", async () => {
  mockHotel(hotel());
  await expect(getBookingTotal("hotel", "b")).resolves.toEqual({ amountCents: 19999, currency: "usd" });
});

it.each<[string, object, string]>([
  ["expired hold", hotel({ hold_expires_at: past() }), "Hold expired"],
  ["unpriced booking", hotel({ room_fee_total: null }), "Booking has no price"],
])("hotel rejects an %s", async (_label, value, message) => {
  mockHotel(value);
  await expect(getBookingTotal("hotel", "b")).rejects.toThrow(message);
});

it("rejects an unknown flow", async () => {
  await expect(getBookingTotal("car", "b")).rejects.toThrow("Unknown flow type");
});
