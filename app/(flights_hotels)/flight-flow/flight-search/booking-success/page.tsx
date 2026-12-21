import { FlightBookingSuccess } from "@/components/sections/flights/flight_booking_success";
import { queryFlightToken } from "@/helpers/query_flights";
import { readSuccessToken } from "@/utils/secure_link";
import { prisma } from "@/lib/prisma";
import { classStyle } from "@/utils/inputClassName";
import { canAccessFlightBooking } from "@/lib/booking_access";

type SuccessToken = {
  bookingId: string;
  flowType: "flight" | "hotel";
  iat: number;
};

const FlightBookingSuccessPage = async ({
  searchParams,
}: {
  searchParams: Promise<{ bookingId: string }>;
}) => {
  const encrypted = (await searchParams).bookingId;
  if (!encrypted) return <div className={classStyle}>Invalid Booking</div>;

  const payload = readSuccessToken<SuccessToken>(encrypted);
  if (!payload) {
    return (
      <div className={classStyle}>This link is invalid or has expired</div>
    );
  }

  if (payload.flowType !== "flight" || !payload.bookingId) {
    return <div className={classStyle}>Unknown Booking Type</div>;
  }

  if (!(await canAccessFlightBooking(payload.bookingId))) {
    return <div className={classStyle}>Booking not found</div>;
  }

  const booking = await prisma.booking.findFirst({
    where: { id: payload.bookingId, status: "CONFIRMED" },
    include: {
      passengers: {
        orderBy: { passenger_index: "asc" },
        select: { first_name: true, last_name: true },
      },
      seats: { select: { extra_fee: true } },
      flightOffer: { select: { token: true } },
    },
  });

  if (!booking) return <div className={classStyle}>Booking not found</div>;

  const flightData = await queryFlightToken({
    adults: booking.adults,
    child: booking.children,
    infant: booking.infants,
    token: booking.flightOffer.token,
  });

  const passengerNames = booking.passengers.map((p) =>
    `${p.first_name} ${p.last_name}`.trim(),
  );
  const seatFees = booking.seats.reduce((sum, s) => sum + s.extra_fee, 0);

  return (
    <FlightBookingSuccess
      offers={flightData}
      totalTravelers={booking.total_travelers}
      passengerNames={passengerNames}
      paymentIntentId={booking.payment_intent_id ?? ""}
      liveSeatFeesTotal={seatFees}
      bookingId={booking.id}
    />
  );
};

export default FlightBookingSuccessPage;
