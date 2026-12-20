# Golobe — Travel Booking Platform

A full-stack flight and hotel booking platform built with **Next.js (App Router)**, **TypeScript**, **Prisma** and **PostgreSQL**. Users can search for hotels and flights, compare prices in their own currency, hold a room or seat, pay with **Stripe**, and get a confirmation email and a downloadable PDF ticket.

The project is also a learning vehicle: it deliberately works through the problems real booking systems face (availability, concurrency, price integrity, payments, auth). See [`docs/LEARNING_NOTES.md`](docs/LEARNING_NOTES.md).

> **Status:** feature-complete for the core hotel and flight flows; hardening and optimization work is tracked in [`docs/OPTIMIZATION_NOTES.md`](docs/OPTIMIZATION_NOTES.md).

---

## Table of contents

1. [Features](#features)
2. [Tech stack](#tech-stack)
3. [How it works (at a glance)](#how-it-works-at-a-glance)
4. [Project structure](#project-structure)
5. [Getting started](#getting-started)
6. [Environment variables](#environment-variables)
7. [Scripts](#scripts)
8. [Data generation](#data-generation)
9. [Testing and quality checks](#testing-and-quality-checks)
10. [Deployment notes](#deployment-notes)
11. [Known limitations and roadmap](#known-limitations-and-roadmap)
12. [Documentation index](#documentation-index)

---

## Features

**Hotels**
- Destination search with live suggestions (city, state, country or hotel name)
- Availability-aware search: results depend on dates, rooms, adults and children
- Guest-based pricing (adult and child rates), nights and total computed server-side
- Listing filters (price, rating, amenities) and sorting
- Hotel detail page: photo gallery with modal, rooms, amenities, rules, map, reviews
- Reviews with 1–5 star ratings (one review per user per hotel)
- Favourites (works for guests via a cookie and merges into the account on sign-in)
- Recent searches

**Flights**
- Airport search, one-way and round-trip offers, multiple segments
- Filters by airline, stops, time and price
- Passenger forms and an interactive seat map with seat fees

**Booking and payment**
- Time-limited hold on a room (15 minutes) or on selected seats while the customer completes checkout
- Serializable database transaction prevents double-booking
- Stripe PaymentIntents with new cards or saved cards
- Server-side payment verification before a booking is confirmed
- Confirmation email (Resend) and PDF ticket with barcode

**Accounts**
- Email/password and Google sign-in (NextAuth)
- Password reset with a one-time code sent by email
- Editable profile, avatar and cover image (Cloudinary), extra emails
- Booking history (upcoming and past) and saved payment cards

**Platform**
- Currency selector (default NGN) using cached exchange rates
- Zod validation on server actions
- Daily automated data generation through GitHub Actions

---

## Tech stack

| Area | Technology |
| --- | --- |
| Framework | Next.js 16 (App Router, Server Components, Server Actions), React 19 |
| Language | TypeScript (strict mode) |
| Database | PostgreSQL |
| ORM | Prisma 7 with the `@prisma/adapter-pg` driver adapter |
| Auth | NextAuth v4 (JWT sessions), Google OAuth, credentials with bcrypt |
| Payments | Stripe (PaymentIntents, SetupIntents) |
| Email | Resend with React Email-style components |
| Media | Cloudinary (profile images) |
| UI | Tailwind CSS 4, Ant Design, GSAP, react-toastify |
| Validation | Zod 4 |
| PDFs and barcodes | `@react-pdf/renderer`, `bwip-js` |
| Testing | Jest, Testing Library |
| Automation | GitHub Actions (scheduled data generation) |

---

## How it works (at a glance)

```
Browser
  │  (search form → URL search params)
  ▼
Next.js App Router
  ├─ Server Components  → read data (helpers/*, lib/*)
  ├─ Server Actions     → write data (lib/actions/*)
  └─ Route Handlers     → /api/* (suggestions, uploads, PDF tickets, auth)
  │
  ▼
Prisma (driver adapter) ──► PostgreSQL
  │
  ├─► Stripe   (payments, saved cards)
  ├─► Resend   (emails)
  └─► Cloudinary (images)
```

**Hotel booking lifecycle**

```
Search ─► Listing ─► Hotel detail ─► "Book now"
                                         │
                       createHotelBooking (server action)
                       • validates input, re-computes the price
                       • serializable transaction checks availability
                       • creates booking: status IN_PROGRESS, hold 15 min
                                         │
                      Guest details ─► Contact info ─► Payment
                                         │
                       Stripe confirms the card payment
                                         │
                       confirmHotelBookingAndNotify
                       • verifies the PaymentIntent with Stripe
                       • IN_PROGRESS → CONFIRMED (once)
                       • sends the confirmation email
                                         │
                                  Booking success page
```

**Flight booking lifecycle**

```
Search ─► Listing ─► Flight Segment detail ─► "Book now"
                                         │
                       createBookingAction (server action)
                       • validates input, re-computes the price
                       • serializable transaction checks availability
                       • creates booking: status IN_PROGRESS, hold 15 min
                                         │
                      Passenger details ─► Contact info ─► Seat selection ─► Payment
                                         │
                       Stripe confirms the card payment
                                         │
                       confirmBookingAndNotify
                       • verifies the PaymentIntent with Stripe
                       • IN_PROGRESS → CONFIRMED (once)
                       • sends the confirmation email
                                         │
                                  Booking success page
```

A deeper explanation lives in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

---

## Project structure

```
app/                     Routes (App Router)
  (flights_hotels)/        hotel-flow, flight-flow, account-flow
  api/                     auth, cloudinary, hotels/destination,
                           flights/airports, tickets/{flight,hotel}/[id]
  signin, signup, forgot-password
components/              UI, grouped by feature
  sections/{hotels,flights,accounts,favourites,home}
  reusable, navigation, modals, registration, emails, pdf, currency, icons
lib/                     Server-side logic
  actions/                 Server Actions (bookings, cards, account, reviews…)
  auth.ts, prisma.ts, stripe.ts, resend.ts, cloudinary.ts, currency.ts
  zod_schema.ts            Validation schemas
helpers/                 Query and utility helpers (query_hotels.ts, …)
prisma/
  schema/                  Multi-file schema (user, account, flights, hotels, cards)
  migrations/              SQL migrations
create_data/             Data generation scripts (hotels, flights)
types/  utils/           Shared types and small utilities
__test__/                Jest tests
.github/workflows/       Scheduled data generation
```

---

## Getting started

### Prerequisites

- Node.js 22 or newer
- npm
- A PostgreSQL database (Local at first and then migrated to Supabase)
- Accounts and keys for: Google OAuth, Auth.js, Stripe (test mode), Resend, Cloudinary

### 1. Install

```bash
git clone https://github.com/AnitaIkediashi/travel-booking-website.git
cd travel-booking-website
npm install        # also runs `prisma generate` via postinstall
```

### 2. Configure environment

Create a `.env` file in the project root and fill in the values from the [table below](#environment-variables).

### 3. Create the database schema

```bash
npx prisma migrate deploy      # apply existing migrations
# or, while developing schema changes:
npx prisma migrate dev
```

### 4. Seed sample data

```bash
npm run generate_hotels
npm run generate_flights
```

Run each a few times to build up a larger catalogue (see [Data generation](#data-generation)).

### 5. Run the app

```bash
npm run dev
```

Open <http://localhost:3000>.

### Stripe in development

Use Stripe **test mode** keys and the test card `4242 4242 4242 4242` or go to [PayPal test cards](https://www.paypalobjects.com/en_GB/vhelp/paypalmanager_help/credit_card_numbers.htm) with any future expiry date and any CVC.

---

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | Pooled connection string used by the app at runtime |
| `DIRECT_URL` | yes | Direct connection string used by the Prisma CLI (migrate, studio) |
| `AUTH_SECRET` | yes | Secret used to sign NextAuth JWTs |
| `NEXTAUTH_URL` | yes (prod) | Public base URL of the site |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | yes | Google OAuth |
| `STRIPE_SECRET_KEY` | yes | Server-side Stripe key |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | yes | Browser-side Stripe key |
| `RESEND_API_KEY` | yes | Sending email |
| `ENCRYPTION_KEY` | yes | 64 hex characters (32 bytes), used to encrypt the booking-success link |
| `CLOUDINARY_URL` | yes | Cloudinary credentials (read by the SDK automatically). The three separate `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` variables also work |

Generate an encryption key:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
also got encryption key for encryption of url from [randomkeygen](https://randomkeygen.com/)

Never commit `.env` files. They are already in `.gitignore`.

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm start` | Run the production build |
| `npm run lint` | ESLint |
| `npm test` | Jest (single run) |
| `npm run test:watch` | Jest in watch mode |
| `npm run generate_hotels` | Add or refresh generated hotels, rooms, prices, reviews |
| `npm run generate_flights` | Add generated flights and offers |
| `npx tsc --noEmit` | Type-check the whole project |

---

## Data generation

Real inventory does not exist for this project, so realistic data is generated:

- `create_data/hotel_data.ts` creates hotels in real cities with consistent coordinates, ratings and amenities tied to price level, plus rooms, guest prices, reviews and rules. Each run adds a small batch (about 9–15 hotels) until a capacity of 1,000 is reached, then refreshes the stalest hotels.
- `create_data/flight_data.ts` generates flight offers a number of days ahead using the airport and carrier catalogue in `create_data/flight_catalog.ts`.
- Two GitHub Actions workflows run these scripts daily at 03:00 UTC. They need the `DATABASE_URL` and `DIRECT_URL` repository secrets and can also be triggered manually.

> Point the scheduled workflows at a database you are happy to have changed every day.

---

## Testing and quality checks

```bash
npx tsc --noEmit    # types
npm run lint        # lint
npm test            # unit tests
```

At the time of the last review: the type-check passed with zero errors and lint reported zero errors (six minor warnings). The unit tests cover helpers, Zod schemas and a debounce hook. Booking, pricing and payment logic still need tests; this is the top item in the roadmap.

---

## Deployment notes

- Built for a serverless host such as Vercel with a pooled Postgres connection (`DATABASE_URL`) and a direct connection for migrations (`DIRECT_URL`).
- Run `npx prisma migrate deploy` as part of the release, not `migrate dev`.
- Add your production domain to the Google OAuth redirect URIs and set `NEXTAUTH_URL`.
- Add a Stripe webhook endpoint once it is implemented (see the roadmap).
- Add Cloudinary and any image hosts you use to `images.remotePatterns` in `next.config.ts`.

---

## Known limitations and roadmap

Short list; the full, prioritized version is in [`docs/OPTIMIZATION_NOTES.md`](docs/OPTIMIZATION_NOTES.md).

- [ ] Stripe webhook so a paid booking is confirmed even if the browser closes
- [ ] Tighter payment verification (booking ownership, currency, hold expiry)
- [ ] Ownership checks on booking-detail server actions; expiry on the success link
- [ ] Rate limiting and safer OTP generation for password reset
- [ ] Database indexes for search; pagination for hotel listings
- [ ] Make the root layout cacheable (avoid per-request session and profile queries)
- [ ] Tests for pricing, availability and the confirm flow, plus a CI workflow
- [ ] Cancellation and refunds (the `CANCELLED` status exists but no flow uses it)
- [ ] Scheduled clean-up of expired holds and used tokens

---

## Documentation index

| Document | Contents |
| --- | --- |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Layers, data model, booking and payment flows, key design decisions |
| [`docs/OPTIMIZATION_NOTES.md`](docs/OPTIMIZATION_NOTES.md) | Prioritized review findings with file references and fixes |
| [`docs/LEARNING_NOTES.md`](docs/LEARNING_NOTES.md) | Software engineering concepts to take from the project, plus exercises |

---

<!--
## License

Add a license of your choice (for a portfolio project, MIT is common).
-->
