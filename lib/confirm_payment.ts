import { stripe } from "@/lib/stripe";
import {
  isPaymentForBooking,
  isPaymentValid,
  refundPayment,
} from "@/lib/payment_verification";

export type PaymentAdapter = {
  flowType: "hotel" | "flight";
  find(
    bookingId: string,
  ): Promise<{ status: string; payment_intent_id: string | null } | null>;
  total(bookingId: string): Promise<{ amountCents: number; currency: string }>;
  markConfirmed(bookingId: string, paymentIntentId: string): Promise<number>;
  notify(bookingId: string): Promise<unknown>;
};

export type ConfirmResult =
  | { success: true; alreadyConfirmed?: true }
  | { success: false; message: string; retryable?: true };

export async function confirmPayment(
  adapter: PaymentAdapter,
  bookingId: string,
  paymentIntentId: string,
): Promise<ConfirmResult> {
  try {
    const pi = await stripe.paymentIntents.retrieve(paymentIntentId);

    const booking = await adapter.find(bookingId);
    if (!booking) return { success: false, message: "Booking not found" };

    if (booking.status === "CONFIRMED") {
      if (booking.payment_intent_id === pi.id) {
        return { success: true, alreadyConfirmed: true };
      }
      // Paid a second time with a different payment: give that one back
      if (isPaymentForBooking(pi, bookingId)) await refundPayment(pi.id);
      return { success: false, message: "Booking already paid" };
    }

    let valid = false;
    try {
      const { amountCents, currency } = await adapter.total(bookingId);
      valid = isPaymentValid(pi, {
        bookingId,
        flowType: adapter.flowType,
        baseCents: amountCents,
        baseCurrency: currency,
      });
    } catch (e) {
      console.error("Total check failed:", e); // e.g. "Hold expired"
    }

    if (!valid) {
      // The other caller (browser vs webhook) may have confirmed a moment ago
      const latest = await adapter.find(bookingId);
      if (
        latest?.status === "CONFIRMED" &&
        latest.payment_intent_id === pi.id
      ) {
        return { success: true, alreadyConfirmed: true };
      }
      if (isPaymentForBooking(pi, bookingId)) await refundPayment(pi.id);
      return { success: false, message: "Payment could not be verified" };
    }

    const changed = await adapter.markConfirmed(bookingId, pi.id);
    if (changed === 0) {
      // Lost the race. Find out who won before deciding anything.
      const winner = await adapter.find(bookingId);
      if (winner?.status === "CONFIRMED") {
        if (winner.payment_intent_id === pi.id) {
          return { success: true, alreadyConfirmed: true };
        }
        await refundPayment(pi.id);
        return { success: false, message: "Booking already paid" };
      }
      await refundPayment(pi.id);
      return { success: false, message: "Booking is no longer available" };
    }

    await adapter.notify(bookingId); // never throws, so a mail problem can't fail the booking
    return { success: true };
  } catch (error) {
    console.error("confirmPayment error:", error);
    return {
      success: false,
      message: "Failed to confirm booking",
      retryable: true,
    };
  }
}
