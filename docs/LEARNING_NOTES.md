# What to Take From This Project

This project is more than a booking site. It touches most of the ideas that separate "I can build pages" from "I can build systems people trust with money". Use this document to study the code you already wrote, name the concepts in it, and practise them.

Each lesson has: the idea, **where it lives in your code**, and a **question to test yourself**.

## Contents

1. [Core lessons](#core-lessons)
2. [Mistakes worth studying](#mistakes-worth-studying)
3. [Exercises](#exercises)
4. [How to talk about this project](#how-to-talk-about-this-project)
5. [Reading list](#reading-list)

---

## Core lessons

### 1. Never trust the client

**Idea:** anything from the browser (prices, ids, flags) can be forged. The server decides.
**In your code:** `createHotelBooking` recomputes the price with `getRoomQuote`; `getHotelTotal` reads the amount from the database; `confirmHotelBookingAndNotify` asks Stripe whether the payment really succeeded; `createReview` re-validates everything even though the form already did.
**Test yourself:** if someone edits the request in dev tools and sends `price: 1`, which line stops it?

### 2. Concurrency and transactions

**Idea:** two people can click "Book" for the last room at the same moment. Without protection, both succeed.
**In your code:** the Serializable transaction in `createHotelBooking` counts reservations and inserts the booking atomically. When PostgreSQL detects a conflict it aborts one transaction (`P2034`) and you show a friendly message.
**Concepts:** ACID, isolation levels (read committed, repeatable read, serializable), race conditions, retries.
**Test yourself:** what would go wrong if you counted reservations *outside* the transaction? Write a test with two simultaneous calls to prove it.

### 3. State machines

**Idea:** a record moves through a limited set of states, and only some moves are legal.
**In your code:** `HotelBookingStatus` (`IN_PROGRESS → CONFIRMED`, plus `CANCELLED` and `COMPLETED`); flights add `HELD` and `EXPIRED`.
**Tip:** guard transitions in the query itself: `updateMany({ where: { id, status: "IN_PROGRESS" }, data: { status: "CONFIRMED" } })`. If `count` is 0 someone else already moved it.
**Test yourself:** which transitions exist in the enum but have no code? (`CANCELLED`, `COMPLETED`.) Design them.

### 4. Idempotency

**Idea:** doing the same operation twice must not double its effect. Networks retry, users double-click, webhooks are delivered more than once.
**In your code:** the guarded `updateMany` in the confirm step; `saveGuest` finds by `(booking, guest_index)` before creating; favourites use `upsert`; unique constraints on `payment_intent_id`, reviews and favourites.
**Test yourself:** call `confirmHotelBookingAndNotify` twice in parallel. How many emails are sent? Why?

### 5. Money handling

**Idea:** money has rules: no floating-point errors, no silent currency mixing, history must not change.
**In your code:** `Decimal(10, 2)` columns, `toCents` before calling Stripe, `round2`, and a **price snapshot** on `HotelBooking` so catalogue changes do not rewrite old bookings.
**Test yourself:** why is `0.1 + 0.2 !== 0.3` a problem for invoices? Why does the account detail page show the wrong price today? (See optimization note 5.)

### 6. Data modelling and constraints

**Idea:** the database is the last line of defence. Put rules where no bug can skip them.
**In your code:** unique composites (`user_id + hotel_id` for reviews), `onDelete` choices with the written strategy (`Cascade` for dependent content, `Restrict` for booking history), composite index `(room_id, checkin_time, checkout_time)` for the hottest query.
**Test yourself:** what happens to a user's bookings when the user is deleted? (`SetNull`.) Is that what you want legally and for support?

### 7. SQL beyond CRUD

**Idea:** some questions are best answered in one well-written query.
**In your code:** `searchAvailableHotels` uses `LEFT JOIN LATERAL` to compute "rooms already booked" and "review summary" per row, parameterized with `Prisma.sql`, with `LIKE` wildcards escaped.
**Concepts:** joins, `LATERAL`, aggregates, interval overlap (`start < other.end AND end > other.start`), SQL injection and parameterization, query plans.
**Test yourself:** run `EXPLAIN ANALYZE` on that query. Which step is slowest? Which index changes it?

### 8. Indexes

**Idea:** an index is a sorted shortcut. It helps only when the query matches its shape.
**Key facts:** foreign keys are not indexed automatically in PostgreSQL; a composite index works from the left (an index on `(user_id, hotel_id)` does not help `WHERE hotel_id = …`); `ILIKE '%x%'` and `LOWER(col) = …` need trigram or expression indexes.
**Test yourself:** list the columns in your search `WHERE` and `JOIN` clauses and mark which are indexed. (See optimization note 12.)

### 9. Server Components, Client Components and Server Actions

**Idea:** in the App Router, render on the server by default, and move to the client only for interactivity.
**In your code:** pages are Server Components that read `searchParams` and query the database; 61 files use `"use client"`; writes go through Server Actions.
**Concepts:** what runs where, what gets sent to the browser, serialization of props, why `redirect()` must not be inside `try/catch`, why a Server Action is a public endpoint that must check permissions itself.
**Test yourself:** why does reading `cookies()` in the root layout make every page dynamic? (Optimization note 9.)

### 10. URL as application state

**Idea:** put shareable state (search criteria) in the URL instead of in memory.
**In your code:** search params carry destination, dates and guests through the whole flow, validated by the server at each step.
**Trade-off:** shareable and refresh-safe, but every parameter is untrusted input.

### 11. Authentication and authorization

**Idea:** authentication answers "who are you?"; authorization answers "may you do this?". They are separate checks.
**In your code:** NextAuth JWT sessions, bcrypt hashing, hashed reset tokens, a response that does not reveal whether an email exists, and ownership scoping such as `findFirst({ id, userId })`.
**Gaps to study:** rate limiting, secure random numbers, brute-force lockout, authorization on booking-detail actions (notes 3, 4, 14).

### 12. Third-party integrations and webhooks

**Idea:** other systems fail, are slow, and call you back. Design for that.
**In your code:** Stripe PaymentIntents and SetupIntents, Resend email that never fails a booking, Cloudinary uploads with validation.
**Missing piece:** a Stripe webhook. Learn the pattern: the browser result is a *hint*, the webhook is the *truth*.

### 13. Caching and revalidation

**Idea:** cache what is slow and rarely changes, never what must be exact.
**In your code:** exchange rates are fetched with `next: { revalidate: 43200 }`; `revalidatePath` after a review; availability and prices are deliberately not cached.
**Test yourself:** which data may be 12 hours old, and which must be live?

### 14. Testing strategy

**Idea:** tests protect the parts that hurt most when they break.
**Today:** 56 tests on helpers, schemas and a hook; one is stale.
**Next:** unit tests for pricing and overlap, integration tests with a real database for the booking transaction, one end-to-end test for the happy path. See optimization note 18.

### 15. Automation and delivery

**Idea:** repeatable work belongs in a pipeline.
**In your code:** GitHub Actions run the data generators daily; Prisma migrations are versioned SQL.
**Next:** a CI workflow (type-check, lint, test, build) on every pull request.

### 16. Writing things down

**Idea:** future you is a stranger. The comments at the top of `hotels.prisma` (delete strategy) and `card-actions.ts` (why PaymentIntents) are good habits. This documentation set is the next step: README for newcomers, architecture for understanding, notes for decisions.

---

## Mistakes worth studying

Real bugs and gaps found in this code are the best teachers. Understand *why* each happened.

| Finding | Concept it teaches |
| --- | --- |
| Paid but unconfirmed if the browser closes | Client results are hints; use webhooks |
| Payment not tied to a booking id | Verify identity of objects, not just amounts |
| Booking history shows today's catalogue price | Snapshot data at the moment of the event |
| Search and checkout count availability differently | Single source of truth for business rules |
| `room_left` column never updated | Derived data should be computed or kept in sync |
| Reset code from `Math.random` with no attempt limit | Secure randomness and brute-force defence |
| Root layout reads cookies and the database | Static versus dynamic rendering |
| JWT callback queries the database every time | Cost hides inside helpers |
| Foreign keys without indexes | How the database actually finds rows |
| Stale test passing the old bug | Tests are code; update them with behaviour |
| Unused packages, packages missing from `package.json` | Dependency hygiene and reproducible installs |

---

## Exercises

Do them in order. Each one is small, real and testable. Write the test first when you can.

### Level 1: Fix and prove

1. **Fix the stale test** (note 17) and run `npm test` green.
2. **Show the paid price** on the account hotel detail page using the booking snapshot. Add a test that proves the page does not change when the catalogue price changes.
3. **Unify availability**: extract one function used by search and checkout. Write tests for back-to-back stays and partial overlaps.
4. **Remove unused dependencies** and add `tsx` as a devDependency. Confirm `npm run generate_hotels` works from a clean clone.

### Level 2: Make it safe

5. **Webhook**: implement `/api/webhooks/stripe`, test it with the Stripe CLI, and show that closing the tab right after paying still confirms the booking.
6. **Verify payment ownership**: reject a PaymentIntent whose `metadata.bookingId` differs. Write the test with a mocked Stripe client.
7. **Ownership checks** on booking-detail actions, plus expiry on the success link.
8. **Secure reset codes**: `crypto.randomInt`, HMAC, an attempts counter and rate limiting.

### Level 3: Make it fast

9. **Measure first:** record `EXPLAIN ANALYZE` for the search with 1,000 hotels and a Lighthouse score for the home page.
10. **Add the indexes** from note 12, measure again, and keep only those that are used.
11. **Paginate** the listing and push grouping into SQL. Compare response size and time.
12. **Make the home page static** by removing session and profile reads from the root layout. Prove it with the build output (the route should show as static).

### Level 4: Grow the product

13. **Cancellation and refunds**: define the rules (free until X days before), implement the `CANCELLED` transition, refund through Stripe, release the room, send an email.
14. **Housekeeping job**: expire stale holds and delete old tokens on a schedule.
15. **Observability**: add Sentry, structured logs with a booking id on each line, and one dashboard that shows bookings created, confirmed and abandoned.
16. **Concurrency proof**: an integration test that fires 20 simultaneous bookings at a room with 3 units and asserts exactly 3 succeed.

---

## How to talk about this project

Use specifics. Interviewers remember problems you solved, not technologies you listed.

**One-sentence summary:**
"A full-stack flight and hotel booking platform in Next.js, Prisma and PostgreSQL with Stripe payments, where I focused on preventing double-booking, verifying payments server-side and keeping prices consistent."

**Strong stories (each maps to code you wrote):**

1. *Double-booking:* "Two users could book the last room. I moved the availability check and insert into a serializable transaction and handled serialization failures with a retryable message."
2. *Price integrity:* "The server recomputes the quote and the payment amount; the browser never sends a price. The booking stores a price snapshot so later catalogue changes don't alter history."
3. *Idempotent confirmation:* "Confirmation flips `IN_PROGRESS → CONFIRMED` with a conditional update, so retries and concurrent calls send one email."
4. *Review and hardening:* "I audited my own system and found paid-but-unconfirmed bookings (no webhook), search and checkout counting availability differently, and a layout that made every page dynamic. I fixed them and measured the result." (Do the fixes first, then use this story with real numbers.)

**Before you say it in an interview, be able to answer:**
What is the isolation level and why? What happens on a serialization failure? What if the webhook arrives before the browser call? How do you know the search query is fast? What would you do first with a week and a team?

**CV bullets (replace the numbers with yours after you measure):**
- Built a booking platform (Next.js, TypeScript, Prisma, PostgreSQL, Stripe) with availability holds that prevent double-booking under concurrent requests.
- Cut search latency from X ms to Y ms by adding composite and trigram indexes and moving aggregation into SQL.
- Implemented idempotent Stripe payment confirmation with signed webhooks and server-side amount verification.
- Raised automated test coverage from 3 test files to N, covering pricing, availability and payment flows, and added a CI pipeline.

---

## Reading list

- **PostgreSQL documentation:** transaction isolation, indexes, `EXPLAIN`, `pg_trgm`.
- **Stripe documentation:** PaymentIntents, webhooks, idempotency keys, testing.
- **Next.js documentation:** Server and Client Components, caching, Server Actions security.
- **OWASP Top 10** and the OWASP Cheat Sheets for authentication, session management and password storage.
- **"Designing Data-Intensive Applications"** (Martin Kleppmann): chapters on transactions and consistency.
- **Prisma documentation:** transactions, raw queries, migrations.
- **Google SRE book / "Release It!"**: failure handling, timeouts, retries.

> Keep a short engineering journal in the repo (`docs/decisions/`). For every non-trivial change write: the problem, the options, the choice and why. Five lines is enough. In six months this will teach you more than any course.