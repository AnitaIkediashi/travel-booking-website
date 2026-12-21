/** @jest-environment node */
import { canAccessBooking, isValidBookingAccess, signBookingAccess } from "@/lib/booking_access";
import { prisma } from "@/lib/prisma";
import { cookies } from "next/headers";
import { getServerSession } from "next-auth";

jest.mock("@/lib/prisma", () => ({
  prisma: { booking: { findUnique: jest.fn() }, hotelBooking: { findUnique: jest.fn() } },
}));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("next/headers", () => ({ cookies: jest.fn() }));
jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));

const find = jest.mocked(prisma.hotelBooking.findUnique);
const session = jest.mocked(getServerSession);
const setCookie = (value?: string) =>
  jest.mocked(cookies).mockResolvedValue({ get: () => (value ? { value } : undefined) } as never);
const owner = (userId: string | null) => find.mockResolvedValue({ userId } as never);

beforeAll(() => {
  process.env.AUTH_SECRET = "test-secret";
});
beforeEach(() => jest.resetAllMocks());

it("ties a token to one booking and one flow", () => {
  const token = signBookingAccess("hotel", "b1");
  expect(isValidBookingAccess("hotel", "b1", token)).toBe(true);
  expect(isValidBookingAccess("hotel", "b2", token)).toBe(false);
  expect(isValidBookingAccess("flight", "b1", token)).toBe(false);
  expect(isValidBookingAccess("hotel", "b1", "short")).toBe(false);
  expect(isValidBookingAccess("hotel", "b1", undefined)).toBe(false);
});

it.each([
  ["the owner", "u1", true],
  ["another user", "u2", false],
])("signed-in booking: %s", async (_label, id, allowed) => {
  owner("u1");
  session.mockResolvedValue({ user: { id } });
  await expect(canAccessBooking("hotel", "b1")).resolves.toBe(allowed);
});

it("allows a guest only with the signed cookie", async () => {
  owner(null);
  setCookie();
  await expect(canAccessBooking("hotel", "b1")).resolves.toBe(false);
  setCookie(signBookingAccess("hotel", "b1"));
  await expect(canAccessBooking("hotel", "b1")).resolves.toBe(true);
});

it("denies a missing id or booking", async () => {
  find.mockResolvedValue(null);
  await expect(canAccessBooking("hotel", null)).resolves.toBe(false);
  await expect(canAccessBooking("hotel", "nope")).resolves.toBe(false);
});
