# Architecture

This document explains how the application is put together, why key decisions were made, and where to look in the code. It describes the code as reviewed, including known gaps, which are marked **Gap**.

## Contents

1. [Overview](#1-overview)
2. [Layers and responsibilities](#2-layers-and-responsibilities)
3. [Routing and URL state](#3-routing-and-url-state)
4. [Data model](#4-data-model)
5. [Hotel search and availability](#5-hotel-search-and-availability)
6. [Pricing](#6-pricing)
7. [Booking lifecycle](#7-booking-lifecycle)
8. [Payments](#8-payments)
9. [Authentication and sessions](#9-authentication-and-sessions)
10. [Other features](#10-other-features)
11. [Data generation](#11-data-generation)
12. [Testing](#12-testing)
13. [Design decisions](#13-design-decisions)
14. [Glossary](#14-glossary)

---

## 1. Overview

A monolithic Next.js application. One codebase contains the UI, the server logic and the API endpoints, talking to one PostgreSQL database and three third-party services.

```mermaid
flowchart LR
  U[Browser] --> N[Next.js app]
  N --> P[(PostgreSQL)]
  N --> S[Stripe]
  N --> R[Resend]
  N --> C[Cloudinary]
  G[GitHub Actions] -->|daily seed| P
```

Size at review time: about 25,000 lines of TypeScript, 215 `.tsx` files (61 of them client components), and 36 database models across five Prisma schema files.

## 2. Layers and responsibilities

| Layer | Location | Responsibility |
| --- | --- | --- |
| Pages | `app/**/page.tsx` | Server Components. Read `searchParams`, call a query helper, pass data to UI |
| UI | `components/**` | Presentational and interactive components, grouped by feature |
| Queries | `helpers/query_hotels.ts`, `helpers/query_flights.ts`, `lib/get_*.ts` | Read-only data access, including raw SQL for search |
| Actions | `lib/actions/*.ts` | Server Actions: every write goes through here (bookings, cards, account, reviews, favourites) |
| Route handlers | `app/api/**` | HTTP endpoints for things that are not form-style actions: suggestions, uploads, PDF tickets, NextAuth |
| Validation | `lib/zod_schema.ts` | Zod schemas shared by forms and actions |
| Integrations | `lib/stripe.ts`, `lib/resend.ts`, `lib/cloudinary.ts` | Thin SDK clients |
| Schema | `prisma/schema/*.prisma` | Data model, split by domain |

**Rule of thumb used in the codebase:** pages read, actions write, and anything that handles money, identity or availability is decided on the server.

### Request flow for a read

```
URL (?destination=Lagos&checkIn=…&adults=2…)
  → page.tsx (Server Component)
  → searchAvailableHotels(params)       // helpers/query_hotels.ts
  → queryFlightData(params)       // helpers/query_flights.ts
  → prisma.$queryRaw(SQL)
  → groupByHotel(rows)                   // listing page
  → <HotelListingWrapper hotelData=… />  // client UI
  → <FlightListingWrapper data=… />  // client UI
```

### Request flow for a write

```
Button click (client component)
  → server action (e.g. createHotelBooking, createFlightBooking)
  → validate → authorize → transaction
  → redirect() or return { error }
```

## 3. Routing and URL state

Search state lives in the URL. This keeps pages shareable and server-renderable and avoids a global store for search.

| Route | Purpose |
| --- | --- |
| `/` | Home: search, destinations, reviews |
| `/hotel-flow` and `/hotel-flow/hotel-search` | Hotel search |
| `/hotel-flow/hotel-search/listing` | Results |
| `/hotel-flow/hotel-search/listing/hotel-detail/[...slug]` | Hotel detail (`hotelId`, `token`, dates and guests in search params) |
| `/hotel-flow/hotel-search/listing/hotel-detail/booking` | Checkout for a hotel (`bookingId`) |
| `/hotel-flow/hotel-search/booking-success` | Confirmation, opened with an encrypted `bookingId` |
| `/hotel-flow/favourites` | Saved hotels |
| `/flight-flow/...` | Same shape for flights, plus seat selection |
| `/account-flow` | Tabs: account, history, payments |
| `/account-flow/hotel/[id]`, `/account-flow/flight/[id]` | Booking details |
| `/signin`, `/signup`, `/forgot-password` | Auth screens |

Route constants live in `utils/page_routes.ts` so paths are not repeated as strings.

API routes:

| Endpoint | Auth | Purpose |
| --- | --- | --- |
| `GET /api/hotels/destination?query=` | public | Suggestions: cities, states, countries, hotels |
| `GET /api/flights/airports?query=` | public | Airport suggestions from the static catalogue |
| `POST /api/cloudinary` | session | Validate and upload avatar or cover image |
| `GET /api/tickets/hotel/[id]` and `/flight/[id]` | session, owner only | Generate a PDF ticket with a barcode |
| `/api/auth/[...nextauth]` | n/a | NextAuth |
| `/api/webhooks/stripe` | n/a | monitor transactions on the server from stripe cli |

## 4. Data model

Five Prisma files under `prisma/schema/`: `user`, `account`, `card-details`, `hotels`, `flights`.

### Hotels (core entities)

```mermaid
erDiagram
  Hotels ||--o{ Rooms : has
  Hotels ||--o{ Reviews : has
  Hotels ||--o{ Rules : has
  Hotels ||--o{ HotelFavourite : "saved by"
  Reviews ||--o| Rating : has
  Rooms ||--o| RoomPriceBreakdown : "price summary"
  Rooms ||--o{ GuestPrices : "adult / child rate"
  Currency ||--o{ RoomPriceBreakdown : in
  Currency ||--o{ GuestPrices : in
  HotelBooking ||--o{ BookingRooms : reserves
  Rooms ||--o{ BookingRooms : "reserved in"
  HotelBooking ||--o{ Guest : lists
  User ||--o{ HotelBooking : makes
  User ||--o{ Reviews : writes
```

### Flights (core entities)

```mermaid
erDiagram
  Airline ||--o{ Flight : operates
  Airport ||--o{ Flight : "departs from"
  Airport ||--o{ Flight : "arrives at"
  Flight ||--|{ FlightFare : "priced by cabin"
  Flight ||--o{ Seat : has
  Currency ||--o{ FlightFare : in
  User ||--o{ FlightBooking : makes
  FlightBooking }o--|{ Flight : includes
  FlightBooking ||--|{ Passenger : lists
  Seat |o--o{ Passenger : "assigned to"
```

Notable details:

- **Money** uses `Decimal(10, 2)`. Raw SQL casts to `float` at the boundary so the client receives plain numbers.
- **`BookingRooms`** holds one row per room reserved, with `checkin_time` and `checkout_time`. It carries the index `(room_id, checkin_time, checkout_time)` that makes availability queries cheap.
- **`HotelBooking`** snapshots the price at booking time: `room_base_total`, `room_tax_total`, `room_fee_total`, `currency_code`, `currency_symbol`. Later catalogue changes do not rewrite history.
- **`onDelete` strategy** is documented at the top of `hotels.prisma`: cascade for dependent content, `Restrict` for anything that would erase booking history.
- **Uniqueness as a rule:** `Reviews(user_id, hotel_id)`, `HotelFavourite(ownerId, hotel_id)`, `HotelBooking.payment_intent_id`. The database enforces these even if application code has a bug.
- **Owner ids:** favourites and recent searches use `ownerId`, which is the user id when signed in or a guest cookie id otherwise. On sign-in, `mergeGuestFavourites` moves guest favourites to the account.

### Users

`User` has credentials (`password`, hashed), profile fields, `stripeCustomerId`, and relations to `Account` (OAuth), `CardDetails` (Stripe payment method references and display data only), `UserEmail` (extra emails), bookings, and reviews. `PasswordResetToken` and `OtpToken` support password reset.

### Flights

`FlightOffers` → `Segment` / `Legs` → `Carriers`, with `PriceBreakdown` and `TravelerPrice` for fares, `Seat` and `SeatAvailability` for seat maps, and `Booking` (table `flight_booking`) with `Passenger`. Flight booking statuses: `IN_PROGRESS`, `HELD`, `CONFIRMED`, `EXPIRED`, `CANCELLED`.

## 5. Hotel search and availability

Implemented in `helpers/query_hotels.ts` as one raw SQL query (`searchAvailableHotels`) with parameters bound through `Prisma.sql`, which prevents SQL injection.

1. **Validate** the parameters. Return an empty list for invalid dates, past dates, fewer than one adult, and so on.
2. **Destination filter:** if the user picked a suggestion, filter exactly on id, city, state or country. If they typed free text, match with `ILIKE` against city, state, country and name. `%` and `_` are escaped.
3. **Availability:** for each room type, count the `booking_rooms` rows that overlap the requested stay and belong to a booking that is `CONFIRMED`, or `IN_PROGRESS` with an unexpired hold:

   ```
   available = rooms.total_rooms − overlapping_reserved
   overlap   = existing.checkin < requested.checkout AND existing.checkout > requested.checkin
   ```

   Two half-open ranges overlap exactly when each starts before the other ends. This also allows back-to-back stays (checkout day equals next check-in day).
4. **Aggregation:** `LATERAL` subqueries compute the review count and average rating per hotel.
5. **Pricing:** joins the adult and child rates and computes price per night and stay total.
6. The listing page groups rows by hotel in JavaScript and shows the cheapest room as the "from" price.

The detail page reuses the same query with `includeSoldOut: true` so sold-out rooms still appear, marked unavailable.

**Gap:** the availability rule used by `createHotelBooking` also counts `COMPLETED` bookings; the search does not. The two should share one definition.

**Gap:** `Rooms.room_left` is a stored column that nothing updates when bookings are made. Some queries (favourites, random hotels) still filter on it. Availability should come from the computed value only.

## 6. Pricing

- Rates are **per guest per night**: `adult_rate × adults + child_rate × children`.
- `stay_total = price_per_night × nights`.
- `getRoomQuote` (same file) recomputes the price on the server when a booking starts. The client never sends a price.
- A service fee was intentionally left out for now; the booking total equals the room total.
- Currency display: prices are stored in USD. `lib/currency.ts` fetches exchange rates (cached for 12 hours via Next's fetch cache) and the `Price` component converts for display using a `currency` cookie, defaulting to NGN.

**Decisions to confirm and document:**

- The number of rooms does not change the total (the model is per guest). That is a valid choice, but it should be deliberate and tested.
- The customer may see prices in NGN while Stripe charges in the booking's `currency_code` (USD by default). Show the charge currency at checkout, or charge in the displayed currency.

## 7. Booking lifecycle

```mermaid
stateDiagram-v2
  [*] --> IN_PROGRESS: createHotelBooking (hold 15 min)
  IN_PROGRESS --> CONFIRMED: payment verified
  IN_PROGRESS --> IN_PROGRESS: hold lapses (ignored by availability)
  CONFIRMED --> COMPLETED: after stay (not automated yet)
  CONFIRMED --> CANCELLED: cancellation (not built yet)
```

### Creating a booking (`lib/actions/hotel_booking.ts → createHotelBooking`)

1. Clamp guest and room counts, parse and validate dates.
2. Recompute the price with `getRoomQuote`.
3. Open a **Serializable** transaction:
   - count overlapping reservations (confirmed, completed, or unexpired holds),
   - reject with `SOLD_OUT` if `total_rooms − taken < rooms`,
   - create `HotelBooking` and its `BookingRooms` rows with `hold_expires_at = now + 15 min`.
4. If two transactions collide, PostgreSQL aborts one with a serialization failure (Prisma error `P2034`). The code turns it into a friendly "try again" message.
5. `redirect()` to the booking page with all search parameters preserved. It is called **outside** the `try/catch` because `redirect()` works by throwing.

> **Note:** Same booking logic goes for flights

### Why a hold instead of locking the room

A hold is a row with an expiry. Availability queries simply ignore expired holds, so no background job is required for correctness. Stale `IN_PROGRESS` rows are only clutter and can be cleaned up on a schedule.

### Checkout steps

Guest details (`saveGuest`, upsert by `(booking, guest_index)` so refresh cannot duplicate) → contact info (`saveHotelContactInfo`; a signed-in user's account email always wins) → payment. Each step re-checks that the booking is still `IN_PROGRESS` and the hold has not expired (`getEditableBooking`).

## 8. Payments

### Current flow

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as Server action
  participant S as Stripe
  participant D as Database
  B->>A: processPaymentIntent(card info, bookingId)
  A->>D: read booking total (server-side)
  A->>S: create PaymentIntent(amount, currency)
  A-->>B: clientSecret
  B->>S: confirmCardPayment(clientSecret) 
  S-->>B: succeeded
  B->>A: confirmHotelBookingAndNotify(bookingId, paymentIntentId)
  A->>S: retrieve PaymentIntent
  A->>A: check status = succeeded and amount matches
  A->>D: UPDATE … WHERE status = IN_PROGRESS → CONFIRMED
  A->>B: success (email sent)
```

What is already done well:

- The amount comes from the database, never from the browser.
- The confirm step re-reads the PaymentIntent from Stripe and compares status and amount.
- `updateMany({ where: { status: "IN_PROGRESS" } })` makes confirmation idempotent: concurrent or repeated calls confirm once and send one email.
- Card data never touches the server; only Stripe's `payment_method` reference and display fields (last 4, brand, expiry) are stored.
- Saved cards belong to a Stripe Customer; card deletion detaches the payment method.

**Gaps (priority):**

1. There is **no Stripe webhook**. If the browser closes after Stripe takes the money but before the confirm call runs, the customer has paid and the booking stays `IN_PROGRESS`.
2. The confirm step does not check that the PaymentIntent's `metadata.bookingId` equals the booking, that the currency matches, or that the hold had not expired.

### Recommended flow

Keep the client call for speed and add `POST /api/webhooks/stripe` handling `payment_intent.succeeded`. Both paths call the same idempotent confirm function.

## 9. Authentication and sessions

- **NextAuth v4** with JWT sessions (30-day lifetime, refreshed at most once a day) and the Prisma adapter.
- Providers: Google, and Credentials (email and password checked with `bcrypt`, cost 12).
- The JWT stores only the user id and image URLs. Name, email and phone are removed from the token and loaded from the database when needed, so personal data is not sitting in a cookie.
- Server code gets the user from `getServerSession(authOptions)` and uses `session.user.id`. Actions always scope queries by that id (for example `findFirst({ id, userId })`).
- **Password reset:** request code → hashed one-time code stored with an expiry → verify code → short-lived reset token (hashed in the database) → set a new password. The first step answers identically whether or not the email exists, to avoid revealing accounts.
- **Guests:** unauthenticated users can browse and favourite (cookie id) and can check out as guests (`userId` is null on the booking).

**Gaps:** reset codes are generated with `Math.random`, hashed without a secret, and not rate-limited; there is no rate limiting anywhere yet; the JWT callback queries the database on every session read. See the optimization notes.

## 10. Other features

- **Favourites** (`lib/actions/favourites-action.ts`, `lib/owner.ts`, `lib/favourite-context.tsx`): owner id is user id or guest cookie; a floating dock lists saved hotels.
- **Reviews** (`lib/actions/create_review.ts`): server re-checks session, category list, star range and text length; unique per user and hotel; the author name is read from the database.
- **Emails** (`components/emails`, `helpers/send_*_confirmation.ts`): React components rendered to HTML and sent with Resend. Email failure never fails a booking.
- **PDF tickets** (`app/api/tickets/...`): `@react-pdf/renderer` builds the PDF and `bwip-js` renders a Code 128 barcode of the payment intent id. The route checks ownership and status.
- **Profile images** (`app/api/cloudinary/route.ts`): session required, type and size validated (JPG, PNG, WebP; max 4 MB), resized by Cloudinary on upload.
- **Booking-success link** (`utils/crypto.ts`): the booking id is wrapped in an AES-256-GCM token (random IV and authentication tag), so the URL cannot be forged or read. **Gap:** the token contains `iat` but expiry is never enforced.

## 11. Data generation

`create_data/hotel_data.ts` (about 950 lines) builds believable inventory: real cities with consistent state, country and coordinates; ratings and amenities correlated with the destination's price level; rooms with adult and child rates; reviews and rules. It grows to a capacity of 1,000 hotels in small daily batches and then refreshes the stalest rows, which mimics how real platforms re-sync listings.

`create_data/flight_data.ts` creates offers a few days ahead from the catalogue in `flight_catalog.ts`.

Both run on a schedule from `.github/workflows/`.

Because the hotel job refreshes prices, anything that displays a **catalogue** price for an **old booking** will drift. The booking snapshot columns exist for this reason; the account hotel detail page should use them.

## 12. Testing

Jest with Testing Library (`jest.config.ts` uses `next/jest`). Current coverage is three files: date and time helpers, Zod schemas, and the debounce hook. One test is stale and failing (it asserts the old behaviour of the hook). The booking, pricing, availability and payment code has no automated tests yet, which is where a regression would cost the most.

## 13. Design decisions

| Decision | Reason | Trade-off |
| --- | --- | --- |
| Search state in the URL | Shareable, server-rendered, back button works | Long URLs; every parameter must be validated on the server |
| Server Actions for writes | Less boilerplate than REST, colocated with auth and validation | Not callable by a mobile app without extra endpoints |
| Raw SQL for search | Availability plus pricing plus review summary in one round trip | Less type-safe; must be tested and indexed carefully |
| Hold rows with expiry | No locks, no cron needed for correctness | Needs housekeeping for stale rows |
| Serializable transactions | Simplest correct way to avoid double-booking | Rare serialization failures need a retry or a friendly error |
| JWT sessions with minimal claims | No session table reads on every request, small cookie | Profile data must be fetched separately |
| Price snapshot on the booking | History is stable if catalogue prices change | Slight duplication of data |
| Multi-file Prisma schema | Domain separation in a large schema | Cross-file relations need care |
| Skip service fee for now | Avoid extra table and UI until needed | Revenue model not represented yet |

## 14. Glossary

- **Hold:** a temporary reservation that expires if payment is not completed.
- **Idempotent:** doing the operation twice has the same effect as doing it once.
- **Serializable isolation:** the strictest transaction isolation level; concurrent transactions behave as if they ran one after another.
- **PaymentIntent:** Stripe's object representing one attempt to collect a specific amount.
- **Webhook:** an HTTP request Stripe sends to your server when something happens (for example a payment succeeds).
- **Snapshot:** copying a value (like a price) onto a record at the time of the event, so later changes do not alter history.