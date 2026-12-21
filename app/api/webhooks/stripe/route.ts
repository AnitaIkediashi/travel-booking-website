import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { confirmBookingByFlow } from "@/lib/booking_flow";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    console.error("STRIPE_WEBHOOK_SECRET is not set");
    return new Response("Webhook not configured", { status: 500 });
  }

  const signature = req.headers.get("stripe-signature");
  if (!signature) return new Response("Missing signature", { status: 400 });

  const rawBody = await req.text(); // Stripe signs the exact bytes, so not req.json()

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, secret);
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  if (event.type !== "payment_intent.succeeded") {
    return new Response(null, { status: 200 });
  }

  const intent = event.data.object;
  const { bookingId, flowType } = intent.metadata;
  if (!bookingId || (flowType !== "hotel" && flowType !== "flight")) {
    return new Response(null, { status: 200 }); // not one of our bookings
  }

  const result = await confirmBookingByFlow(flowType, bookingId, intent.id);

  // 5xx makes Stripe retry later; 200 means "got it, stop sending"
  if (!result.success && result.retryable) {
    return new Response("Temporary failure, please retry", { status: 500 });
  }
  return new Response(null, { status: 200 });
}
