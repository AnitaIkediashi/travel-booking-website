/** @jest-environment node */
import { buildCharge, toMinorUnits } from "@/lib/charge";

const rates = { NGN: 1500, JPY: 150, GBP: 0.8 };

it("uses no minor unit for JPY", () => {
  expect(toMinorUnits(100.4, "jpy")).toBe(100);
  expect(toMinorUnits(100.4, "usd")).toBe(10040);
});

it.each([
  ["USD", "USD", 10000, 1],
  ["USD", "NGN", 15000000, 1500],
  ["USD", "JPY", 15000, 150],
])("charges %s to %s", (from, to, amountMinor, fxRate) => {
  expect(buildCharge(10000, from, to, rates)).toEqual({ currency: to.toLowerCase(), amountMinor, fxRate });
});

it("converts between two non-base currencies", () => {
  expect(buildCharge(10000, "GBP", "NGN", rates).fxRate).toBeCloseTo(1875);
});

it("falls back to the booking currency when rates are missing", () => {
  expect(buildCharge(10000, "usd", "ngn", null)).toEqual({ currency: "usd", amountMinor: 10000, fxRate: 1 });
});
