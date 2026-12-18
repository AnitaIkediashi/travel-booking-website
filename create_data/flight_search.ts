import { randomUUID } from "node:crypto";
import { faker } from "@faker-js/faker";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@/app/generated/prisma/client";
import {
  AIRLINES,
  AIRPORTS,
  findRoute,
  type AirlineCode,
  type AirportCode,
  type RouteOption,
} from "./flight_catalog";

dayjs.extend(utc);
dayjs.extend(timezone);

const CABINS = [
  { name: "Economy", mult: 1, rows: 5, cols: ["A", "B", "C", "D", "E", "F"] },
  { name: "Premium Economy", mult: 1.4, rows: 4, cols: ["A", "B", "C", "D"] },
  { name: "Business", mult: 2.2, rows: 3, cols: ["A", "C", "D", "F"] },
  { name: "First Class", mult: 3.5, rows: 4, cols: ["A", "D"] },
];

type Search = { from: string; to: string; date: string; returnDate?: string }; // dates: YYYY-MM-DD

const logo = (code: string) =>
  `https://images.kiwi.com/airlines/64/${code}.png`;

function hash(text: string) {
  return [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
}

function distanceKm(a: AirportCode, b: AirportCode) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const p = AIRPORTS[a],
    q = AIRPORTS[b];
  const h =
    Math.sin(rad(q.lat - p.lat) / 2) ** 2 +
    Math.cos(rad(p.lat)) *
      Math.cos(rad(q.lat)) *
      Math.sin(rad(q.lng - p.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

// The same airline keeps the same departure time and flight number every day.
function buildSlice(
  from: AirportCode,
  to: AirportCode,
  date: string,
  airline: AirlineCode,
  slot: number,
  via?: AirportCode,
) {
  const seed = hash(`${from}${to}${airline}${slot}`);
  const hour = slot === 0 ? 6 + (seed % 6) : 14 + (seed % 8);
  const minute = (seed % 4) * 15;
  // Read the time as local time at the departure airport, then get the real instant.
  const departure = dayjs
    .tz(
      `${date}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00`,
      AIRPORTS[from].tz,
    )
    .toDate();

  const stops: AirportCode[] = via ? [from, via, to] : [from, to];
  let clock = departure.getTime();
  const legs = stops.slice(1).map((end, i) => {
    const start = stops[i];
    if (i > 0) clock += 150 * 60000; // layover
    const duration = Math.round((distanceKm(start, end) / 800) * 60 + 30);
    const leg = {
      departure_airport_code: start,
      arrival_airport_code: end,
      departure_time: new Date(clock),
      arrival_time: new Date(clock + duration * 60000),
      duration,
    };
    clock += duration * 60000;
    return leg;
  });

  return {
    from,
    to,
    legs,
    departure,
    arrival: new Date(clock),
    duration: Math.round((clock - departure.getTime()) / 60000),
    flightNumber: `${airline}${100 + (seed % 800)}`,
  };
}

async function ensureReferenceData(
  from: AirportCode,
  to: AirportCode,
  options: RouteOption[],
) {
  const codes: AirportCode[] = [
    from,
    to,
    ...options.flatMap((o) => (o.via ? [o.via] : [])),
  ];
  for (const code of codes) {
    const a = AIRPORTS[code];
    const data = {
      airport_name: a.name,
      city: a.city,
      country: a.country,
      image_url: `https://picsum.photos/seed/${code}/800/600`,
    }; // placeholder photo
    await prisma.airport.upsert({
      where: { airport_code: code },
      update: data,
      create: { airport_code: code, ...data },
    });
  }
  for (const code of options.map((o) => o.airline)) {
    await prisma.airlines.upsert({
      where: { iata_code: code },
      update: {},
      create: { iata_code: code, name: AIRLINES[code], logo: logo(code) },
    });
  }
  if ((await prisma.gate.count()) === 0) {
    await prisma.gate.createMany({
      data: Array.from({ length: 30 }, (_, i) => ({
        gate_number: `A${i + 1}`,
        terminal: `Terminal ${(i % 3) + 1}`,
      })),
    });
  }
}

function buildSeats(cabin: (typeof CABINS)[number]) {
  return Array.from({ length: cabin.rows }, (_, r) => r + 1).flatMap((row) =>
    cabin.cols.map((col, i) => {
      const isWindow = i === 0 || i === cabin.cols.length - 1;
      const isExit = row === 1;
      const middle = cabin.cols.length / 2;
      return {
        seat_number: `${row}${col}`,
        cabin_class: cabin.name,
        is_window: isWindow,
        is_aisle: !isWindow && (i === middle - 1 || i === middle),
        is_exit_row: isExit,
        is_booked: Math.random() < 0.35,
        extra_fee: (isExit ? 25 : 0) + (isWindow ? 10 : 0),
      };
    }),
  );
}

// One batch of flights per search. The listing query uses the same key to find them.
export function searchKey({ from, to, date, returnDate }: Search) {
  return `${from.toUpperCase()}-${to.toUpperCase()}-${date}-${returnDate ?? "OW"}`;
}

/**
 * Makes sure flights exist for this search, creating them the first time.
 * Returns the key to query with, or null if the search isn't valid.
 *
 * Rows are built in memory and inserted with a handful of bulk createMany
 * calls, so the number of database round trips stays small and fixed no
 * matter how many flights a search produces.
 */
export async function ensureFlights(search: Search) {
  const { date, returnDate } = search;
  const from = search.from.toUpperCase();
  const to = search.to.toUpperCase();
  const options = findRoute(from, to);
  const today = new Date().toISOString().slice(0, 10);
  if (
    options.length === 0 ||
    date < today ||
    (returnDate && returnDate <= date)
  )
    return null;

  const key = searchKey(search);
  if (
    await prisma.data.findUnique({ where: { id: key }, select: { id: true } })
  )
    return key;

  const origin = from as AirportCode; // safe: a route exists, so both codes are known airports
  const destination = to as AirportCode;
  await ensureReferenceData(origin, destination, options);
  const gates = await prisma.gate.findMany({ select: { id: true } });
  const currency = await prisma.currency.upsert({
    where: { code: "USD" },
    update: {},
    create: { code: "USD", name: "US Dollar", symbol: "$" },
  });
  const slots =
    AIRPORTS[origin].country === AIRPORTS[destination].country ? [0, 1] : [0];
  const km = distanceKm(origin, destination);
  const pickGate = () => faker.helpers.arrayElement(gates).id;

  try {
    await prisma.$transaction(
      async (tx) => {
        await tx.data.create({ data: { id: key } });

        const carriers = await tx.carriers.createManyAndReturn({
          data: options.map(({ airline }) => ({
            carrier_id: randomUUID(),
            name: AIRLINES[airline],
            logo: logo(airline),
            code: airline,
          })),
          select: { id: true, code: true },
        });
        const carrierIds = new Map(carriers.map((c) => [c.code, c.id]));

        const offers: Prisma.FlightOffersCreateManyInput[] = [];
        const seatRows: Prisma.SeatCreateManyInput[] = [];
        const prices: Prisma.PriceBreakdownCreateManyInput[] = [];
        const travelers: Prisma.TravelerPriceCreateManyInput[] = [];
        const fareInfos: Prisma.BrandedFareInfoCreateManyInput[] = [];
        const featuresByOffer = new Map<
          string,
          Omit<Prisma.FeaturesCreateManyInput, "feature_id">[]
        >();
        const segments: Prisma.SegmentCreateManyInput[] = [];
        const flightInfos: Prisma.FlightInfoCreateManyInput[] = [];
        const availabilities: Prisma.SeatAvailabilityCreateManyInput[] = [];
        const legRows: Prisma.LegsCreateManyInput[] = [];

        for (const { airline: code, via } of options) {
          const marketingCarrierId = carrierIds.get(code);
          if (marketingCarrierId === undefined) continue;

          for (const slot of slots) {
            const slices = [
              buildSlice(origin, destination, date, code, slot, via),
            ];
            if (returnDate)
              slices.push(
                buildSlice(destination, origin, returnDate, code, slot, via),
              );
            if (slices[0].departure <= new Date()) continue; // already left today

            const fare =
              (40 + km * 0.09) *
              faker.number.float({ min: 0.85, max: 1.25 }) *
              (returnDate ? 1.85 : 1);

            for (const cabin of CABINS) {
              if (cabin.name === "First Class" && km < 4000) continue;
              const offerId = randomUUID();
              const seats = buildSeats(cabin);
              const seatsLeft = seats.filter((s) => !s.is_booked).length;
              const base = Math.round(fare * cabin.mult);
              const tax = Math.round(base * 0.15);
              const premium = cabin.mult > 2;

              offers.push({
                id: offerId,
                flight_offer_id: key,
                token: faker.string.nanoid(60),
                flight_key: `${key}-${slices[0].flightNumber}`,
                trip_type: returnDate ? "ROUND_TRIP" : "ONE_WAY",
                total_duration: slices.reduce((sum, s) => sum + s.duration, 0),
              });
              seatRows.push(
                ...seats.map((seat) => ({ ...seat, seat_id: offerId })),
              );
              prices.push({
                flight_offer_id: offerId,
                currency_id: currency.id,
                base_amount: base,
                tax_amount: tax,
                total_amount: base + tax,
                discount_amount: 0,
              });
              for (const [type, m] of [
                ["ADULT", 1],
                ["CHILD", 0.8],
                ["INFANT", 0.15],
              ] as const) {
                travelers.push({
                  flight_offer_id: offerId,
                  currency_id: currency.id,
                  passenger_type: type,
                  quantity: 1,
                  base_fare: Math.round(base * m),
                  tax_amount: Math.round(tax * m),
                  total_per_pax: Math.round(base * m) + Math.round(tax * m),
                });
              }
              fareInfos.push({
                branded_fareinfo_id: offerId,
                cabin_class: cabin.name,
              });
              featuresByOffer.set(offerId, [
                {
                  feature_name: "MEAL",
                  category: "DINING",
                  availability: "INCLUDED",
                },
                {
                  feature_name: "WIFI",
                  category: "AMENITIES",
                  availability: premium ? "INCLUDED" : "OPTIONAL",
                },
                {
                  feature_name: "SEAT TYPE",
                  category: "SEAT & SPACE",
                  availability: premium
                    ? "FULLY-RECLINED"
                    : cabin.mult > 1
                      ? "WIDE"
                      : "STANDARD",
                },
                {
                  feature_name: "CONNECTIVITY",
                  category: "USB PORT & POWER OUTLET",
                  availability: premium ? "INCLUDED" : "OPTIONAL",
                },
                {
                  feature_name: "SEATBACK SCREEN",
                  category: "MEDIA",
                  availability: premium ? "INCLUDED" : "OPTIONAL",
                },
              ]);

              slices.forEach((s, index) => {
                const segmentId = randomUUID();
                segments.push({
                  id: segmentId,
                  segment_id: offerId,
                  departure_airport_code: s.from,
                  arrival_airport_code: s.to,
                  departure_time: s.departure,
                  arrival_time: s.arrival,
                  duration: s.duration,
                  cabin_class: cabin.name,
                  slice_index: index,
                  marketingCarrierId,
                });
                flightInfos.push({
                  flight_info_id: segmentId,
                  flight_number:
                    index === 0 ? s.flightNumber : `${s.flightNumber}R`,
                });
                availabilities.push({
                  seat_availability_id: segmentId,
                  seats_left: seatsLeft,
                });
                for (const leg of s.legs) {
                  legRows.push({
                    ...leg,
                    leg_id: segmentId,
                    departure_gate_id: pickGate(),
                    arrival_gate_id: pickGate(),
                  });
                }
              });
            }
          }
        }

        if (offers.length === 0) return;

        await tx.flightOffers.createMany({ data: offers });
        await tx.seat.createMany({ data: seatRows });
        await tx.priceBreakdown.createMany({ data: prices });
        await tx.travelerPrice.createMany({ data: travelers });
        const savedFareInfos = await tx.brandedFareInfo.createManyAndReturn({
          data: fareInfos,
          select: { id: true, branded_fareinfo_id: true },
        });
        await tx.features.createMany({
          data: savedFareInfos.flatMap((info) =>
            (featuresByOffer.get(info.branded_fareinfo_id) ?? []).map((f) => ({
              ...f,
              feature_id: info.id,
            })),
          ),
        });
        await tx.segment.createMany({ data: segments });
        await tx.flightInfo.createMany({ data: flightInfos });
        await tx.seatAvailability.createMany({ data: availabilities });
        await tx.legs.createMany({ data: legRows });
      },
      { timeout: 60000, maxWait: 10000 },
    );
  } catch (error) {
    // P2002: another request created the same search first, which is fine.
    if (
      !(
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
    )
      throw error;
  }
  return key;
}

// Run daily. Removes a search's flights once ALL of its outbound flights have
// departed, and never touches anything that has a booking.
export async function cleanupExpiredFlights() {
  return prisma.data.deleteMany({
    where: {
      flight_offers: {
        every: {
          segments: {
            none: { slice_index: 0, departure_time: { gte: new Date() } },
          },
        },
        none: { bookings: { some: {} } },
      },
    },
  });
}
