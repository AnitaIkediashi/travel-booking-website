/** @jest-environment node */
import { randomBytes } from "crypto";
import { encryptObject, decryptObject } from "@/utils/crypto";
import { readSuccessToken, SUCCESS_LINK_MAX_AGE_MS } from "@/utils/secure_link";
import { parseSearchProps } from "@/utils/parse_search_props";
import { parseSeatNumber } from "@/utils/parse_seats_number";
import { buildDetailHref, resolveStay, formatStayLine } from "@/utils/hotel_functions";
import { rateLimit, resetRateLimits } from "@/lib/rate_limit";

beforeAll(() => {
  process.env.ENCRYPTION_KEY = randomBytes(32).toString("hex");
});

describe("success links", () => {
  it("round-trips and rejects tampering or expiry", () => {
    const iat = 1_000_000;
    const token = encryptObject({ bookingId: "b1", iat });
    expect(decryptObject(token)).toEqual({ bookingId: "b1", iat });
    expect(readSuccessToken(token, iat)).not.toBeNull();
    expect(readSuccessToken(token, iat + SUCCESS_LINK_MAX_AGE_MS + 1)).toBeNull();
    const [iv, tag, data] = token.split(".");
    const flipped = (data[0] === "A" ? "B" : "A") + data.slice(1);
    expect(readSuccessToken(`${iv}.${tag}.${flipped}`, iat)).toBeNull();
    expect(readSuccessToken("garbage", iat)).toBeNull();
  });
});

describe("search params", () => {
  it("clamps guest and room numbers", () => {
    const parsed = parseSearchProps({ adults: "99", children: "-2", rooms: "abc" } as Parameters<typeof parseSearchProps>[0]);
    expect(parsed).toMatchObject({ adults: 10, children: 0, rooms: 1 });
  });

  it("parses seat numbers", () => {
    expect(parseSeatNumber("12C")).toEqual({ row: 12, column: "C" });
    expect(parseSeatNumber("C12")).toBeNull();
  });
});

describe("hotel stay", () => {
  beforeAll(() => jest.useFakeTimers().setSystemTime(new Date(2026, 11, 21, 12)));
  afterAll(() => jest.useRealTimers());

  it("defaults to tonight", () => {
    expect(resolveStay(() => null)).toEqual({
      checkIn: "2026-12-21", checkOut: "2026-12-22", adults: 1, children: 0, rooms: 1,
    });
  });

  it("uses singular and plural labels", () => {
    expect(formatStayLine({ checkIn: "2026-12-24", checkOut: "2026-12-26", adults: 2, children: 1, rooms: 1 }))
      .toContain("1 room, 2 adults, 1 child");
  });

  it("moves past dates forward in detail links", () => {
    const href = buildDetailHref(
      { id: "h1", token: "t", name: "Eko" },
      { checkIn: "2026-01-01", checkOut: "2026-01-02", adults: 1, children: 0, rooms: 1 },
    );
    expect(href).toContain("checkIn=2026-12-23");
    expect(href).toContain("checkOut=2026-12-24");
  });
});

describe("rateLimit", () => {
  beforeEach(resetRateLimits);

  it("blocks over the limit and resets after the window", () => {
    expect(rateLimit("ip", 2, 1000, 0).allowed).toBe(true);
    expect(rateLimit("ip", 2, 1000, 1).allowed).toBe(true);
    expect(rateLimit("ip", 2, 1000, 400)).toEqual({ allowed: false, retryAfterMs: 600 });
    expect(rateLimit("ip", 2, 1000, 1000).allowed).toBe(true);
  });
});
