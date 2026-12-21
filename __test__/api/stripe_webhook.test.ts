/** @jest-environment node */
import { POST } from "@/app/api/webhooks/stripe/route";
import { confirmBookingByFlow } from "@/lib/booking_flow";
import { stripe } from "@/lib/stripe";

jest.mock("@/lib/stripe", () => ({
  stripe: { webhooks: { constructEvent: jest.fn() } },
}));
jest.mock("@/lib/booking_flow", () => ({ confirmBookingByFlow: jest.fn() }));

const construct = jest.mocked(stripe.webhooks.constructEvent);
const confirm = jest.mocked(confirmBookingByFlow);

const request = (signature: string | null = "sig") =>
  new Request("http://localhost/api/webhooks/stripe", {
    method: "POST",
    body: "{}",
    headers: signature ? { "stripe-signature": signature } : {},
  });
const event = (
  metadata: Record<string, string>,
  type = "payment_intent.succeeded",
) =>
  construct.mockReturnValue({
    type,
    data: { object: { id: "pi_1", metadata } },
  } as never);

beforeEach(() => {
  jest.resetAllMocks();
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";
});

it("rejects a missing or bad signature", async () => {
  expect((await POST(request(null))).status).toBe(400);
  construct.mockImplementation(() => {
    throw new Error("bad");
  });
  expect((await POST(request())).status).toBe(400);
  expect(confirm).not.toHaveBeenCalled();
});

it("ignores events that are not our bookings", async () => {
  event({});
  expect((await POST(request())).status).toBe(200);
  event({ bookingId: "b1", flowType: "hotel" }, "charge.failed");
  expect((await POST(request())).status).toBe(200);
  expect(confirm).not.toHaveBeenCalled();
});

it.each([
  [{ success: true } as const, 200],
  [{ success: false, message: "no" } as const, 200],
  [{ success: false, message: "later", retryable: true } as const, 500],
])("maps %j to %i", async (result, status) => {
  event({ bookingId: "b1", flowType: "flight" });
  confirm.mockResolvedValue(result);
  expect((await POST(request())).status).toBe(status);
  expect(confirm).toHaveBeenCalledWith("flight", "b1", "pi_1");
});
