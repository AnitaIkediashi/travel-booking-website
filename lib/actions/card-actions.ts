"use server";

import { z } from "zod";
import { prisma } from "../prisma";
import { SaveCardOnSignupPayload } from "@/types/card_type";
import { getServerSession } from "next-auth";
import { authOptions } from "../auth";
import { cardSchema } from "../zod_schema";
import { stripe } from "../stripe";
import { getBookingTotal } from "../booking_total";
import Stripe from "stripe";
import { chargeFor } from "../charge";

/**
 * 1. This file is intended to hold server actions related to card management, such as adding, updating, or deleting cards. These actions will interact with the database and handle the business logic for card operations.
 * 2. I am also going to be using Zod for input validation in these actions to ensure that the data being processed is valid and secure.
 * 3. I am using 'unknown' cos i might know the shape of the data yet
 * 4. Every Zod schema stores an array of refinements. Refinements are a way to perform custom validation that Zod doesn't provide a native API for. the .refine API only generates a single issue with a "custom" error code, but .superRefine() makes it possible to create multiple issues using any of Zod's internal issue types
 * 5. safeParse method is the non-throwing way to validate data in Zod: it returns an object that either contains the parsed data or a ZodError, so you can avoid try/catch.
 * 6. For the Stripe integration, I use the Payment Intents API rather than the Checkout Session API because the checkout flow is fully customized on my side instead of relying on Stripe’s default checkout. This allows me to include elements like tax, discounts, and service fees directly in the total amount. The Payment Intents API is used to collect and process payments immediately, while a PaymentIntent object manages the entire payment lifecycle—from creation to completion—and handles any required authentication steps along the way.
 * Note:  PaymentIntent requires a customer-configured Account or Customer object - authenticated 
 * 7. By adding the **expand property**, you are telling Stripe: "Don't just give me the ID string; go fetch the full object and embed it right here." With expansion, your result becomes a nested object:
 */

export async function processPaymentIntent(
  rawData: unknown,
  bookingId: string,
  flowType: string,
) {
  const validated = cardSchema.safeParse(rawData);
  if (!validated.success) {
    return { success: false, errors: z.treeifyError(validated.error) };
  }

  try {
    const { amountCents, currency } = await getBookingTotal(
      flowType,
      bookingId,
    );

    const charge = await chargeFor(amountCents, currency);

    const paymentIntent = await stripe.paymentIntents.create({
      amount: charge.amountMinor,
      currency: charge.currency,
      setup_future_usage: validated.data.saveCard ? "off_session" : undefined,
      metadata: {
        bookingId,
        flowType,
        // used later to re-check the amount; set by the server, never the browser
        chargeCurrency: charge.currency,
        fxRate: String(charge.fxRate),
        cardName: validated.data.cardName,
        country: validated.data.country,
        saveCard: String(validated.data.saveCard),
      },
    });

    return {
      success: true,
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id,
    };
  } catch (error) {
    console.error("Payment Error:", error);
    return { success: false, message: "Could not start payment" };
  }
}

export async function saveCardToDatabase(paymentIntentId: string) {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    return { success: false, redirect: "/signin" };
  }

  const userId = session.user.id;

  try {
    const paymentIntent = await stripe.paymentIntents.retrieve(
      paymentIntentId,
      { expand: ["payment_method"] },
    );

    const pm = paymentIntent.payment_method as Stripe.PaymentMethod;

    if (paymentIntent.metadata.saveCard === "true" && pm.card) {
      const cardName = paymentIntent.metadata.cardName;
      const last4 = pm.card.last4;
      const expMonth = pm.card.exp_month;
      const expYear = pm.card.exp_year;

      // Duplicate check
      const existingCard = await prisma.cardDetails.findFirst({
        where: { cardName, last4, expMonth, expYear, userId },
      });

      if (existingCard) {
        return {
          success: false,
          message: "Card already exists",
          hasCardAlreadyCreated: true,
        };
      }

      // ── Create or get Stripe customer HERE ──────────────────
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { stripeCustomerId: true, email: true },
      });

      let stripeCustomerId = user?.stripeCustomerId;

      if (!stripeCustomerId && user) {
        const customer = await stripe.customers.create({
          email: user.email,
          metadata: { userId },
        });

        stripeCustomerId = customer.id;

        await prisma.user.update({
          where: { id: userId },
          data: { stripeCustomerId: customer.id },
        });
      }

      // Attach payment method to customer
      await stripe.paymentMethods.attach(pm.id, {
        customer: stripeCustomerId!,
      });
      // ────────────────────────────────────────────────────────

      await prisma.cardDetails.create({
        data: {
          stripePaymentMethodId: pm.id,
          cardType: pm.card.brand,
          last4,
          expMonth,
          expYear,
          cardName,
          country: paymentIntent.metadata.country,
          userId,
        },
      });

      return { success: true };
    }

    return { success: false, message: "Save card option not selected" };
  } catch (error) {
    console.error("Migration Error:", error);
    return {
      success: false,
      message: "An error occurred while saving the card",
    };
  }
}


export async function saveCardOnSignup(cardData: SaveCardOnSignupPayload) {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    return { success: false, redirect: "/signin" };
  }

  const userId = session.user.id;

  try {
    // Duplicate check
    const existingCard = await prisma.cardDetails.findFirst({
      where: {
        last4: cardData.last4,
        expMonth: cardData.expMonth,
        expYear: cardData.expYear,
        userId,
      },
    });

    if (existingCard) {
      return {
        success: false,
        message: "Card already exists",
        hasCardAlreadyCreated: true,
      };
    }

    await prisma.cardDetails.create({
      data: {
        stripePaymentMethodId: cardData.stripePaymentMethodId,
        cardType: cardData.cardType,
        last4: cardData.last4,
        expMonth: cardData.expMonth,
        expYear: cardData.expYear,
        cardName: cardData.cardName,
        country: cardData.country,
        userId,
      },
    });

    return { success: true };
  } catch (error) {
    console.error("Save Card Error:", error);
    return {
      success: false,
      message: "An error occurred while saving the card",
    };
  }
}

export async function getCardInfo() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    return { success: false, cards: [] };
  }

  try {
    const cards = await prisma.cardDetails.findMany({
      where: { userId: session.user.id },
      orderBy: { id: "desc" }, 
    });

    return { success: true, cards };
  } catch (error) {
    console.error("Get Card Error:", error);
    return { success: false, cards: [] };
  }
}

export async function processPaymentWithSavedCard(
  savedCardId: string,
  bookingId: string,
  flowType: string,
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return { success: false, redirect: "/signin" };

  try {
    const card = await prisma.cardDetails.findFirst({
      where: { id: savedCardId, userId: session.user.id },
    });
    if (!card) return { success: false, message: "Card not found." };

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { stripeCustomerId: true },
    });
    if (!user?.stripeCustomerId)
      return { success: false, message: "No Stripe customer found." };

    const { amountCents, currency } = await getBookingTotal(
      flowType,
      bookingId,
    );

    const charge = await chargeFor(amountCents, currency);

    const paymentIntent = await stripe.paymentIntents.create({
      amount: charge.amountMinor,
      currency: charge.currency,
      customer: user.stripeCustomerId,
      payment_method: card.stripePaymentMethodId,
      confirm: true,
      off_session: true,
      metadata: {
        bookingId,
        flowType,
        chargeCurrency: charge.currency,
        fxRate: String(charge.fxRate),
        userId: session.user.id,
        cardName: card.cardName,
        country: card.country,
      },
    });

    return {
      success: true,
      paymentIntentId: paymentIntent.id,
      status: paymentIntent.status,
    };
  } catch (error) {
    if (
      error instanceof Stripe.errors.StripeCardError &&
      error.code === "authentication_required"
    ) {
      return {
        success: false,
        message:
          "This card needs extra verification. Please use 'Add card' instead.",
      };
    }
    console.error("Saved card payment error:", error);
    return { success: false, message: "Payment failed. Please try again." };
  }
}

// this to save a card without making a payment, for example when a user wants to save a card for future use without making an immediate payment. This is useful for scenarios where users want to store their card details securely for later transactions.
const getOrCreateCustomer = async (userId: string) => {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { stripeCustomerId: true, email: true },
  });
  if (user.stripeCustomerId) return user.stripeCustomerId;

  const customer = await stripe.customers.create({
    email: user.email,
    metadata: { userId },
  });
  await prisma.user.update({
    where: { id: userId },
    data: { stripeCustomerId: customer.id },
  });
  return customer.id;
};

export async function createSetupIntent() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return { success: false as const };

  try {
    const setupIntent = await stripe.setupIntents.create({
      customer: await getOrCreateCustomer(session.user.id),
      payment_method_types: ["card"],
      usage: "off_session",
    });
    return { success: true as const, clientSecret: setupIntent.client_secret };
  } catch (error) {
    console.error("Setup Intent Error:", error);
    return { success: false as const };
  }
}

export async function saveCardFromSetup(
  setupIntentId: string,
  cardName: string,
  country: string,
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return { success: false, message: "Please sign in." };
  const userId = session.user.id;

  try {
    const intent = await stripe.setupIntents.retrieve(setupIntentId, {
      expand: ["payment_method"],
    });
    const pm = intent.payment_method as Stripe.PaymentMethod | null;
    const customerId = await getOrCreateCustomer(userId);

    if (
      intent.status !== "succeeded" ||
      intent.customer !== customerId ||
      !pm?.card
    ) {
      return { success: false, message: "Card could not be verified." };
    }

    const { brand, last4, exp_month, exp_year } = pm.card;
    const existing = await prisma.cardDetails.findFirst({
      where: { userId, last4, expMonth: exp_month, expYear: exp_year },
    });
    if (existing) {
      await stripe.paymentMethods.detach(pm.id);
      return { success: false, message: "Card already exists." };
    }

    await prisma.cardDetails.create({
      data: {
        stripePaymentMethodId: pm.id,
        cardType: brand,
        last4,
        expMonth: exp_month,
        expYear: exp_year,
        cardName,
        country,
        userId,
      },
    });
    return { success: true };
  } catch (error) {
    console.error("Save Card Error:", error);
    return { success: false, message: "Could not save card." };
  }
}

export async function deleteCard(cardId: string) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return { success: false, message: "Please sign in." };

  try {
    const card = await prisma.cardDetails.findFirst({
      where: { id: cardId, userId: session.user.id },
    });
    if (!card) return { success: false, message: "Card not found." };

    // only detach if Stripe has it attached to a customer
    const pm = await stripe.paymentMethods.retrieve(card.stripePaymentMethodId);
    if (pm.customer) await stripe.paymentMethods.detach(pm.id);

    await prisma.cardDetails.delete({ where: { id: card.id } });
    return { success: true };
  } catch (error) {
    console.error("Delete Card Error:", error);
    return { success: false, message: "Could not delete card." };
  }
}
