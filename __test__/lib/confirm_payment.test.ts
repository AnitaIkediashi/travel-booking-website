/** @jest-environment node */
import { confirmPayment, type PaymentAdapter } from "@/lib/confirm_payment";
import { stripe } from "@/lib/stripe";

jest.mock("@/lib/stripe", () => ({
  stripe: { paymentIntents: { retrieve: jest.fn() }, refunds: { create: jest.fn() } },
}));

const retrieve = jest.mocked(stripe.paymentIntents.retrieve);
const refund = jest.mocked(stripe.refunds.create);

const intent = {
  id: "pi_1",
  status: "succeeded",
  currency: "usd",
  amount_received: 10000,
  metadata: { bookingId: "b1", flowType: "hotel" },
};
const pending = { status: "IN_PROGRESS", payment_intent_id: null };

const makeAdapter = () => ({
  flowType: "hotel" as const,
  find: jest.fn<ReturnType<PaymentAdapter["find"]>, [string]>().mockResolvedValue(pending),
  total: jest.fn().mockResolvedValue({ amountCents: 10000, currency: "usd" }),
  markConfirmed: jest.fn().mockResolvedValue(1),
  notify: jest.fn().mockResolvedValue(undefined),
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => {});
  retrieve.mockResolvedValue(intent as unknown as Awaited<ReturnType<typeof stripe.paymentIntents.retrieve>>);
});

const run = (a: PaymentAdapter) => confirmPayment(a, "b1", "pi_1");

it("confirms and notifies once", async () => {
  const a = makeAdapter();
  await expect(run(a)).resolves.toEqual({ success: true });
  expect(a.markConfirmed).toHaveBeenCalledWith("b1", "pi_1");
  expect(a.notify).toHaveBeenCalledTimes(1);
  expect(refund).not.toHaveBeenCalled();
});

it("is safe to repeat (browser and webhook)", async () => {
  const a = makeAdapter();
  a.find.mockResolvedValue({ status: "CONFIRMED", payment_intent_id: "pi_1" });
  await expect(run(a)).resolves.toEqual({ success: true, alreadyConfirmed: true });
  expect(a.notify).not.toHaveBeenCalled();
  expect(refund).not.toHaveBeenCalled();
});

it("refunds a second, different payment", async () => {
  const a = makeAdapter();
  a.find.mockResolvedValue({ status: "CONFIRMED", payment_intent_id: "pi_old" });
  expect((await run(a)).success).toBe(false);
  expect(refund).toHaveBeenCalledTimes(1);
});

it.each([
  ["wrong amount", () => Promise.resolve({ amountCents: 20000, currency: "usd" })],
  ["expired hold", () => Promise.reject(new Error("Hold expired"))],
])("refunds on %s", async (_label, total) => {
  const a = makeAdapter();
  a.total.mockImplementation(total);
  expect((await run(a)).success).toBe(false);
  expect(refund).toHaveBeenCalledTimes(1);
  expect(a.markConfirmed).not.toHaveBeenCalled();
});

it("refunds when the booking was released before it could be confirmed", async () => {
  const a = makeAdapter();
  a.markConfirmed.mockResolvedValue(0);
  await expect(run(a)).resolves.toMatchObject({ success: false, message: "Booking is no longer available" });
  expect(refund).toHaveBeenCalledTimes(1);
});

it("reports a temporary Stripe failure as retryable", async () => {
  retrieve.mockRejectedValue(new Error("network"));
  await expect(run(makeAdapter())).resolves.toMatchObject({ success: false, retryable: true });
});
