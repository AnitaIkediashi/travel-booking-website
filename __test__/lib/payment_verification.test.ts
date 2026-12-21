/** @jest-environment node */
import { isPaymentValid, isPaymentForBooking, refundPayment } from "@/lib/payment_verification";
import { stripe } from "@/lib/stripe";

jest.mock("@/lib/stripe", () => ({ stripe: { refunds: { create: jest.fn() } } }));

type Snapshot = Parameters<typeof isPaymentValid>[0];
const expected = { bookingId: "b1", flowType: "hotel" as const, baseCents: 10000, baseCurrency: "usd" };
const pi = (over: Partial<Snapshot> = {}): Snapshot => ({
  id: "pi_1",
  status: "succeeded",
  currency: "usd",
  amount_received: 10000,
  metadata: { bookingId: "b1", flowType: "hotel" },
  ...over,
});
const meta = (over: Record<string, string>) => ({ bookingId: "b1", flowType: "hotel", ...over });

describe("isPaymentValid", () => {
  it("accepts an exact payment", () => {
    expect(isPaymentValid(pi(), expected)).toBe(true);
  });

  it("accepts a converted payment using the saved rate", () => {
    const paid = pi({ currency: "ngn", amount_received: 15000000, metadata: meta({ fxRate: "1500" }) });
    expect(isPaymentValid(paid, expected)).toBe(true);
  });

  it.each<[string, Partial<Snapshot>]>([
    ["not succeeded", { status: "processing" }],
    ["another booking", { metadata: meta({ bookingId: "b2" }) }],
    ["another flow", { metadata: meta({ flowType: "flight" }) }],
    ["underpaid by 1 cent", { amount_received: 9999 }],
    ["overpaid", { amount_received: 10001 }],
    ["other currency without a rate", { currency: "ngn" }],
    ["zero rate", { metadata: meta({ fxRate: "0" }) }],
    ["non-numeric rate", { metadata: meta({ fxRate: "abc" }) }],
  ])("rejects: %s", (_label, over) => {
    expect(isPaymentValid(pi(over), expected)).toBe(false);
  });
});

it("isPaymentForBooking needs a succeeded payment for that booking", () => {
  expect(isPaymentForBooking(pi(), "b1")).toBe(true);
  expect(isPaymentForBooking(pi(), "b2")).toBe(false);
  expect(isPaymentForBooking(pi({ status: "canceled" }), "b1")).toBe(false);
});

it("refunds with an idempotency key so it cannot refund twice", async () => {
  await refundPayment("pi_1");
  expect(stripe.refunds.create).toHaveBeenCalledWith(
    { payment_intent: "pi_1" },
    { idempotencyKey: "refund_pi_1" },
  );
});
