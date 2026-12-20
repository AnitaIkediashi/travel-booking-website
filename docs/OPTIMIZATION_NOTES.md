# Optimization and Hardening Notes

A prioritized review of the project. Every item says **where** the issue is, **why** it matters, and **how** to fix it.

## How this review was done

- I read the config, Prisma schemas, server actions, the hotel search and booking code, auth, payments, API routes and key pages.
- I ran `tsc --noEmit`, ESLint and Jest on the code.
- I could **not** run the app or a database here, so performance items are expected improvements, not measurements. Measure before and after with `EXPLAIN (ANALYZE, BUFFERS)` and Lighthouse.
- I did not read every one of the 215 component files. Findings about UI code are based on what I sampled.

| Check | Result |
| --- | --- |
| `tsc --noEmit` (strict) | 0 errors |
| ESLint | 0 errors, 6 warnings (unused `_` variables) |
| Jest | 55 passed, **1 failed** (stale test, see 17) |
| Explicit `any` in app code | none found |
| Size | about 25,000 lines of TypeScript |

## What is already good (keep doing this)

- Prices are recomputed on the server; the client never decides an amount.
- Availability is checked inside a **Serializable** transaction, with the `P2034` retry error handled.
- Payment is verified with Stripe before confirming, and confirmation is idempotent (`updateMany` guarded by status).
- Raw SQL is parameterized with `Prisma.sql`, and `LIKE` wildcards are escaped.
- Sessions hold minimal data; passwords use bcrypt cost 12; reset tokens are stored hashed; the "forgot password" response does not reveal whether an email exists.
- Account updates use an allow-list of fields; ownership is scoped in queries (`id` plus `userId`) for tickets, cards and emails.
- The `onDelete` strategy is written down, money uses `Decimal`, and uniqueness rules live in the database.

## Priority guide

| Level | Meaning | Do |
| --- | --- | --- |
| **P0** | Money, security or wrong data | before any real users |
| **P1** | Performance and scale | before traffic grows |
| **P2** | Code health, tests, tooling | continuously |
| **P3** | Polish | when time allows |

---

## P0: Money, security and correctness

### 1. Add a Stripe webhook

- **Where:** payment is confirmed only when the browser calls `confirmHotelBookingAndNotify` after `stripe.confirmCardPayment` (`components/reusable/card_form.tsx`, `lib/booking_flow.ts`). There is no webhook route.
- **Why:** if the tab closes, the network drops or the browser crashes after Stripe takes the money, the booking stays `IN_PROGRESS`, the hold expires, and the customer has paid for nothing.
- **Fix:** add `app/api/webhooks/stripe/route.ts` and call the same idempotent confirm function from both paths.

```ts
// app/api/webhooks/stripe/route.ts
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
```

Test locally with the Stripe CLI: `stripe listen --forward-to localhost:3000/api/webhooks/stripe`.

### 2. Tighten payment verification

- **Where:** `confirmHotelBookingAndNotify` in `lib/actions/hotel_booking.ts`.
- **Why:** it checks status and amount, but not that the PaymentIntent was created **for this booking**, nor the currency, nor that the hold is still valid. A customer could reuse a succeeded PaymentIntent of the same amount from a different booking. If the hold expired and the room was resold, the payment would still "confirm".
- **Fix:**

```ts
const booking = await prisma.hotelBooking.findUnique({
  where: { id: bookingId },
  select: {
    id: true,
    status: true,
    room_fee_total: true,
    currency_code: true,
    hold_expires_at: true,
  },
});
// …after retrieving the PaymentIntent:
const valid =
  pi.status === "succeeded" &&
  pi.amount === expected &&
  pi.currency === booking.currency_code.toLowerCase() &&
  pi.metadata.bookingId === booking.id &&
  pi.metadata.flowType === "hotel";
```

Decide the policy for an expired hold with a successful payment: re-check availability; if the room is still free, confirm; if not, refund with `stripe.refunds.create({ payment_intent: pi.id })` and tell the customer. Apply the same checks to the flight confirm action.

### 3. Add ownership checks to booking-detail actions and links

- **Where:** `getGuestsForBooking`, `getContactInfoForHotelBooking`, `saveGuest`, `saveHotelContactInfo` (`lib/actions/hotel_booking.ts`), `getSecureBookingUrl` (`lib/actions/encrypt-url-action.ts`) and the booking-success page.
- **Why:** anyone who has a booking id can read the guest names, dates of birth, email and phone, or overwrite them. Booking ids are random UUIDs, so this is a "possession of the link" model, not an open hole, but ids appear in URLs, browser history and logs. Server Actions are also public POST endpoints, so they must check permission themselves.
- **Fix:**
  - If `booking.userId` is set, require `session.user.id === booking.userId`.
  - For guest bookings, set a signed `httpOnly` cookie in `createHotelBooking` and require it in these actions.
  - Enforce expiry on the encrypted success link; the token already contains `iat` but nothing reads it:

```ts
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
if (Date.now() - payload.iat > MAX_AGE_MS) {
  return <div className={classStyle}>This link has expired</div>;
}
```

### 4. Harden the password-reset code

- **Where:** `lib/actions/auth-actions.ts`.
- **Why:**
  - `Math.random()` is not cryptographically secure.
  - A plain SHA-256 of a short code can be reversed by brute force if the table leaks.
  - There is no limit on guesses against `verifyOtp`.
  - `verifyOtp` uses `!` on a user lookup and would throw for a deleted user.
- **Fix:**

```ts
import { randomInt, createHmac } from "crypto";

const generateOtp = () => randomInt(0, 1_000_000).toString().padStart(6, "0");

const hashOtp = (otp: string) =>
  createHmac("sha256", process.env.AUTH_SECRET!).update(otp).digest("hex");
```

Also add an `attempts Int @default(0)` column to `OtpToken`, lock the code after 5 wrong tries, and rate-limit by email and IP (see 14). Consider also requiring email verification at sign-up.

### 5. Booking history shows the wrong price

- **Where:** `app/(flights_hotels)/account-flow/hotel/[id]/page.tsx`: `const totalPrice = first.room.price_breakdown?.total_amount`.
- **Why:** that is the **current catalogue** price of one room, not what the customer paid. The daily seed job refreshes prices, so old bookings will drift. The PDF ticket correctly uses `booking.room_fee_total`, so the two screens disagree.
- **Fix:** use the snapshot on the booking (`room_fee_total`, `currency_code`, `currency_symbol`). While there, replace the `label === "Total Price"` special case in `Detail` with a `children` prop.

### 6. One definition of "available"

- **Where:** `searchAvailableHotels` counts `CONFIRMED` and unexpired holds; `createHotelBooking` also counts `COMPLETED`.
- **Why:** search can show a room that checkout then rejects (or the reverse).
- **Fix:** define the rule once (a SQL fragment or helper such as `RESERVING_STATUSES`) and use it in both places.
- **Related:** `Rooms.room_left` is never updated by bookings but is still used for filtering (`favourites-action.ts`, `random_hotels_to_book.ts`, `hotel_detail_wrapper.tsx` reads the computed value, which is correct). Remove the column or stop reading it, so there is a single source of truth.

### 7. Decide how room count affects the price

- **Where:** `getRoomQuote` and `createHotelBooking`.
- **Why:** the quote is per guest per night; the number of `rooms` is saved on the booking (several `BookingRooms` rows) but never changes the total. That may be intended, but it must be a deliberate, documented, tested rule, because it is what Stripe charges.
- **Fix:** write a unit test that states the rule (for example "2 adults, 2 rooms, 3 nights = X") and fix the code or docs to match.

### 8. Check currency consistency at checkout

- **Where:** `lib/currency.ts` (display defaults to NGN) versus `HotelBooking.currency_code` (default `USD`) and `getHotelTotal`, which charges in `currency_code`.
- **Why:** if the customer sees ₦ but is charged in USD, the amount on their card statement will surprise them.
- **Fix:** show "You will be charged $X USD" at checkout, or create the PaymentIntent in the displayed currency using a rate stored on the booking. Check that Stripe supports your chosen currency for your account.

---

## P1: Performance and scale

### 9. Make the root layout cacheable

- **Where:** `app/layout.tsx` calls `getServerSession`, `getProfile` (a database query), `cookies()` and `getRates()` on every request.
- **Why:** reading cookies and session makes **every page dynamic**, including the home page. Nothing can be served from a CDN, and each page view pays for a profile query.
- **Fix, in order of effort:**
  1. Stop loading the full profile in the root layout. Load it where it is needed (account pages) or fetch it on the client.
  2. Use `useSession()` on the client for the navbar, so the layout does not need `getServerSession`.
  3. Read the currency cookie on the client (it only affects display).
  4. Evaluate Next.js 16 Cache Components / partial prerendering with `Suspense` around the personalized parts.

### 10. The JWT callback queries the database on every session read

- **Where:** `lib/auth.ts`, `callbacks.jwt`: `prisma.user.findUnique(...)` for the image URLs, every time.
- **Why:** each `getServerSession()` call (layout, page, every server action) runs it, so one page view can cost several extra queries.
- **Fix:** read the images once at sign-in and refresh them only when the user changes them, using the `trigger === "update"` path of the callback and `useSession().update()`.

### 11. Prisma client singleton

- **Where:** `lib/prisma.ts` creates a new `PrismaClient` and connection pool every time the module loads.
- **Why:** in development, hot reloads create many pools and eventually exhaust database connections. In serverless, an unbounded pool per instance can exhaust the pooler.
- **Fix:**

```ts
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/app/generated/prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, max: 5 }),
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
```

Remove `import "dotenv/config"`: Next.js loads `.env` itself. Keep it only in the seed scripts if you run them outside Next.

### 12. Add database indexes

- **Where:** `prisma/schema/hotels.prisma`. Only `booking_rooms(room_id, checkin_time, checkout_time)`, `hotel_booking(userId)` and a few others are indexed.
- **Why:** PostgreSQL does not index foreign keys automatically. Search joins `rooms` by `hotel_id`, `guest_prices` by `room_id`, `reviews` by `hotel_id`, and filters bookings by `status` and `hold_expires_at`. Note that `@@unique([user_id, hotel_id])` on reviews cannot serve `WHERE hotel_id = …` because `hotel_id` is its second column (indexes work left to right).
- **Fix:**

```prisma
model Hotels       { @@index([city])  @@index([state])  @@index([country]) }
model Rooms        { @@index([hotel_id]) }
model Reviews      { @@index([hotel_id]) }
model GuestPrices  { @@index([room_id, guest_type]) }
model Guest        { @@index([booking_id]) }
model BookingRooms { @@index([booking_id]) }
model HotelBooking { @@index([status, hold_expires_at]) }
```

(Add the lines to the existing models; do not replace them.)

For text search, add a raw SQL migration. A plain index cannot serve `ILIKE '%term%'` or `LOWER(city) = …`:

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX hotels_name_trgm    ON hotels USING gin (name    gin_trgm_ops);
CREATE INDEX hotels_city_trgm    ON hotels USING gin (city    gin_trgm_ops);
CREATE INDEX hotels_state_trgm   ON hotels USING gin (state   gin_trgm_ops);
CREATE INDEX hotels_country_trgm ON hotels USING gin (country gin_trgm_ops);
CREATE INDEX hotels_city_lower   ON hotels (LOWER(city));
```

Verify each index is used with `EXPLAIN (ANALYZE, BUFFERS)`, and drop the ones that are not.

### 13. Paginate and push work into SQL

- **Where:** `searchAvailableHotels` returns one row per room for every matching hotel, and `groupByHotel` in `listing/page.tsx` groups them in JavaScript. The response grows with the catalogue (up to 1,000 hotels).
- **Fix:** group by hotel in SQL (a CTE, or `DISTINCT ON (hotel_id)` for the cheapest room), apply price, rating and amenity filters in the query when possible, and add `LIMIT` plus a cursor or page parameter. Keep the detail page query unpaged because it needs all rooms of one hotel.
- **Also:** `getFavouriteHotels` loads every review row of every favourite to average the stars. Use an aggregate (`_avg`, or the same `LATERAL` approach as search).

### 14. Rate limiting and security headers

- **Where:** none exists (no `proxy.ts`/`middleware.ts` and no rate-limit code found).
- **Why:** sign-in, sign-up, reset code verification, destination suggestions and uploads can be hammered.
- **Fix:** add a rate limiter (for example Upstash Ratelimit, or a small table-based limiter) on sign-in, sign-up, forgot-password, verify-OTP and the suggestion endpoint. In Next.js 16 the request-interception file is called `proxy.ts`. Add security headers in `next.config.ts`:

```ts
async headers() {
  return [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
      ],
    },
  ];
},
```

Add a Content-Security-Policy last, once you know which Stripe, Google and image hosts you load.

### 15. Reduce bundle weight and dependency clutter

| Item | Finding | Action |
| --- | --- | --- |
| `date-fns` | no imports found | remove (you use `dayjs`) |
| `node-cron` | no imports; cron does not run on serverless | remove; use GitHub Actions or Vercel Cron |
| `@types/bcryptjs` | `bcryptjs` is not installed (you use `bcrypt`) | remove |
| `tsx` | used by `npm run generate_*` but **not in package.json** | add as a devDependency (workflows work only because `npx` downloads it) |
| `@faker-js/faker` | only used by seed scripts but listed in `dependencies` | move to `devDependencies` |
| `jspdf`, `html2canvas`, `react-to-print`, `react-barcode` | client-side ticket printing, while `@react-pdf/renderer` and `bwip-js` already build PDFs on the server | consolidate on the server-side PDF route and remove the client libraries |
| `antd` | used in 29 files | check the bundle analyzer; import only what you use and lazy-load heavy pieces such as date pickers |

```bash
npm uninstall date-fns node-cron
npm uninstall -D @types/bcryptjs
npm install -D tsx @faker-js/faker
```

Check these with the bundle analyzer before deleting; a package may be used through a path my search did not catch.

### 16. Images

- `next.config.ts` allows `loremflickr.com`, `picsum.photos`, `flagcdn.com` and `images.kiwi.com`. If you render Cloudinary avatars through `next/image`, add `res.cloudinary.com`. I did not find where avatars are rendered, so please verify.
- Give gallery images correct `sizes`, use `priority` only for the first visible image, and lazy-load the gallery modal.
- `unoptimized` is on in development only; always test image behaviour with a production build.

---

## P2: Code health, tests and tooling

### 17. Fix the failing test

- `__test__/utils/useDebouncedCallback.test.ts`, last test: it expects the callback to be called once after unmount, but `useDebouncedCallback` now clears its timeout on unmount, so the callback is correctly **not** called. The test documents the old bug.
- Fix: change the assertion to `toHaveBeenCalledTimes(0)` and update the comment. Also delete the commented-out old implementation at the top of `utils/debounceCallback.ts`.

### 18. Test the code that matters most

Today's tests cover date helpers, Zod schemas and one hook (56 tests). Nothing covers money or availability. Suggested order:

1. `getRoomQuote`: nights, adults and children, rounding, missing child price.
2. Availability overlap: back-to-back stays, partial overlap, expired hold, sold out.
3. `createHotelBooking`: sold out, invalid dates, two simultaneous requests for the last room (integration test against a real Postgres).
4. `confirmHotelBookingAndNotify` with a mocked Stripe: wrong amount, wrong booking, already confirmed, expired hold.
5. End-to-end happy path with Playwright: search → detail → book → pay with a test card → success.

Use a throwaway Postgres (Docker locally, a service container in CI) for integration tests.

### 19. Add a CI workflow

The only workflows seed data. Add `.github/workflows/ci.yml`:

```yaml
name: CI
on:
  pull_request:
  push:
    branches: [main]
jobs:
  check:
    runs-on: ubuntu-latest
    env:
      DATABASE_URL: postgresql://user:pass@localhost:5432/db
      DIRECT_URL: postgresql://user:pass@localhost:5432/db
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci
      - run: npx tsc --noEmit
      - run: npm run lint
      - run: npm test
      - run: npm run build
```

Protect `main` so merges require it to pass.

### 20. Validate environment variables once

`process.env.X!` appears for Stripe, Resend, Google and the database. A missing value fails late with a confusing error. Add `lib/env.ts`:

```ts
import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  DIRECT_URL: z.string().min(1),
  AUTH_SECRET: z.string().min(16),
  STRIPE_SECRET_KEY: z.string().startsWith("sk_"),
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: z.string().startsWith("pk_"),
  RESEND_API_KEY: z.string().min(1),
  ENCRYPTION_KEY: z.string().regex(/^[0-9a-f]{64}$/i),
});

export const env = schema.parse(process.env);
```

Also move the hard-coded sender address (`delivered@golobe-booking-website.indevs.in`) into an env variable.

### 21. Stripe details

- A new PaymentIntent is created on every "Pay" click. Create one per booking and reuse or update it, or pass an idempotency key such as `booking-${bookingId}`.
- PaymentIntent `metadata` contains `cardName` and `country`. Keep metadata to ids; store the rest in your database.
- `saveCardOnSignup` saves card fields (last 4, expiry, brand) sent by the browser. Read them from Stripe (`paymentMethods.retrieve`) instead, as `saveCardFromSetup` already does.

### 22. Housekeeping job

Availability ignores expired holds, so this is housekeeping, not correctness. A scheduled job (GitHub Actions or Vercel Cron) should periodically:

- mark expired `IN_PROGRESS` hotel and flight bookings `EXPIRED`, or delete them after some days,
- delete used and expired `OtpToken` and `PasswordResetToken` rows,
- move `CONFIRMED` bookings to `COMPLETED` after checkout (nothing sets `COMPLETED` today, and `CANCELLED` is never set either).

### 23. Repository hygiene

- Remove `temp_delete/`.
- `.swc/` and `app/generated/prisma/` should not be in the zip or the repo (the second is already in `.gitignore`).
- Migration names such as `..._y` and the add-then-remove pair `add_image_public_ids` / `remove_image_public_ids` are fine while learning. Name migrations after intent from now on, and never edit a migration that has been applied elsewhere.
- Fix the six ESLint warnings by replacing `const { x: _, ...rest } = obj` with an `omit` helper, or set `ignoreRestSiblings` in the rule.
- Replace `console.error` with a logger and add error tracking such as Sentry. Remove the 8 `console.log` calls from production paths.

### 24. Make the seed scripts safe

The scheduled workflows write to whatever `DATABASE_URL` secret is configured, every day. Point them at a staging or demo database, keep them idempotent, and keep faker out of production dependencies (see 15).

---

## P3: Polish

- Add `generateMetadata` for hotel detail pages (title, description, Open Graph image), plus `sitemap.ts` and `robots.ts`. The README claims SEO optimization; per-page metadata is what delivers it.
- Add `error.tsx`, `loading.tsx` and `not-found.tsx` at the flow level.
- Disable the "Book now" and "Pay" buttons while a request is running, and show the hold countdown on the checkout page.
- Accessibility pass: labels, focus states in modals, keyboard control of the seat map, alt text.
- Build the cancellation and refund flow (status exists; behaviour does not).

---

## Suggested four-week plan

| Week | Focus | Items |
| --- | --- | --- |
| 1 | Money safety | 1, 2, 5, 6, 7, 17 |
| 2 | Access and auth | 3, 4, 14, 20 |
| 3 | Speed | 9, 10, 11, 12, 13, 16 |
| 4 | Confidence | 18, 19, 22, 15, 23, 24 |

For each item: write a failing test first when you can, make the change, then record before and after numbers (query time, page weight, test count) in your notes. Those numbers become strong talking points in interviews.