import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { toMinorUnits } from "@/lib/charge";

export type ExpectedPayment = {
  bookingId: string;
  flowType: "hotel" | "flight";
  baseCents: number; // booking total in the booking's own currency
  baseCurrency: string; // lower-case, e.g. "usd"
};

type PaymentSnapshot = Pick<
  Stripe.PaymentIntent,
  "id" | "status" | "metadata" | "amount_received" | "currency"
>;

// Valid = succeeded, made for THIS booking, and the amount equals the booking
// total converted with the exchange rate we saved when we created the payment.
export function isPaymentValid(
  pi: PaymentSnapshot,
  expected: ExpectedPayment,
): boolean {
  if (pi.status !== "succeeded") return false;
  if (pi.metadata.bookingId !== expected.bookingId) return false;
  if (pi.metadata.flowType !== expected.flowType) return false;

  const hasRate = pi.metadata.fxRate !== undefined;
  const fxRate = hasRate ? Number(pi.metadata.fxRate) : 1;
  if (!Number.isFinite(fxRate) || fxRate <= 0) return false;

  // No saved rate means it was paid in the booking's own currency
  if (!hasRate && pi.currency !== expected.baseCurrency) return false;

  const expectedMinor = toMinorUnits(
    (expected.baseCents / 100) * fxRate,
    pi.currency,
  );
  return pi.amount_received === expectedMinor;
}

// Money was taken and it was meant for this booking (amount not checked)
export function isPaymentForBooking(
  pi: PaymentSnapshot,
  bookingId: string,
): boolean {
  return pi.status === "succeeded" && pi.metadata.bookingId === bookingId;
}

// The idempotency key means a repeat call can never refund the same payment twice
export async function refundPayment(paymentIntentId: string) {
  return stripe.refunds.create(
    { payment_intent: paymentIntentId },
    { idempotencyKey: `refund_${paymentIntentId}` },
  );
}
