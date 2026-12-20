
import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { confirmBookingByFlow } from "@/lib/booking_flow";

export async function POST(req: Request) {
  const signature = req.headers.get("stripe-signature");
  if (!signature) return new Response("Missing signature", { status: 400 });

  const rawBody = await req.text(); // must be the raw body for signature checks

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      rawBody,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!,
    );
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  if (event.type === "payment_intent.succeeded") {
    const intent = event.data.object;
    const { bookingId, flowType } = intent.metadata;
    if (bookingId && flowType) {
      await confirmBookingByFlow(flowType, bookingId, intent.id);
    }
  }

  return new Response(null, { status: 200 });
}
