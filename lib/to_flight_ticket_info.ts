import type { FlightTicketBooking } from "@/lib/get_history";
import { formatDateTime, getDate } from "@/helpers/convertNumberToTime";

const gateLabel = (gate: { gate_number: string; terminal: string } | null) =>
  gate ? `${gate.gate_number} (${gate.terminal})` : "Available at check-in";

export const toFlightTicketInfo = (booking: FlightTicketBooking) => {
  const offer = booking.flightOffer;
  const first = offer.segments[0];
  if (!first || !booking.payment_intent_id) return null;

  const segmentDetails = offer.segments.map((segment) => {
    const stops = Math.max(0, segment.legs.length - 1);
    const firstLeg = segment.legs[0];

    return {
      sliceIndex: segment.slice_index,
      departAirportCode: segment.departure_airport_code,
      arrivalAirportCode: segment.arrival_airport_code,
      departTime: formatDateTime(segment.departure_time),
      arrivalTime: formatDateTime(segment.arrival_time),
      dateToDepart: getDate(segment.departure_time),
      dateToArrive: getDate(segment.arrival_time),
      flightNumber: segment.flight_info?.flight_number ?? "N/A",
      carrier: segment.marketingCarrier.name,
      stopLabel:
        stops === 0 ? "non stop" : `${stops} stop${stops > 1 ? "s" : ""}`,
      gateType: gateLabel(firstLeg?.departure_gate ?? null),
      legGates: segment.legs.map((leg) => ({
        from: leg.departure_airport_code,
        to: leg.arrival_airport_code,
        departureGate: gateLabel(leg.departure_gate),
        arrivalGate: gateLabel(leg.arrival_gate),
      })),
    };
  });

  const passengers = booking.passengers.map((p) => ({
    name: `${p.first_name} ${p.last_name}`,
    seatNo: p.seat?.seat_number ?? "Not assigned",
  }));

  return {
    departAirportCode: first.departure_airport_code,
    arrivalAirportCode: first.arrival_airport_code,
    departCity: first.departure_airports.city,
    departCountry: first.departure_airports.country,
    arriveCity: first.arrival_airports.city,
    arriveCountry: first.arrival_airports.country,
    tripType: offer.trip_type === "ROUND_TRIP" ? "Round trip" : "One way",
    paymentIntentId: booking.payment_intent_id,
    totalTravelers: booking.total_travelers,
    cabin: offer.branded_fareinfo?.cabin_class,
    // Prisma Decimals must be converted before adding
    totalPrice:
      Number(offer.price_breakdown?.total_amount ?? 0) +
      Number(booking.seat_fees_total ?? 0),
    passengerNames: passengers.map((p) => p.name),
    passengerSeats: passengers,
    segmentDetails,
  };
};
