import { readSuccessToken } from "@/utils/secure_link";
import { canAccessHotelBooking } from "@/lib/booking_access";
import { prisma } from "@/lib/prisma";
import { HotelBookingSuccess } from "@/components/sections/hotels/hotel_booking_success";
import { classStyle } from "@/utils/inputClassName";

type HotelPayload = {
  flowType: "hotel";
  bookingId: string | undefined;
  iat: number;
};

const HotelBookingSuccessPage = async ({
  searchParams,
}: {
  searchParams: Promise<{ bookingId: string }>;
}) => {
  const encrypted = (await searchParams).bookingId;
  if (!encrypted) return <div className={classStyle}>Invalid Booking</div>;

  const payload = readSuccessToken<HotelPayload>(encrypted);
  if (!payload) {
    return (
      <div className={classStyle}>This link is invalid or has expired</div>
    );
  }

  if (payload.flowType !== "hotel" || !payload.bookingId) {
    return <div className={classStyle}>Unknown Booking Type</div>;
  }

  // The link alone is not enough: must be the owner (or the guest's own browser)
  if (!(await canAccessHotelBooking(payload.bookingId))) {
    return <div className={classStyle}>Booking not found</div>;
  }

  const booking = await prisma.hotelBooking.findUnique({
    where: { id: payload.bookingId },
    include: {
      guests: { orderBy: { guest_index: "asc" } },
      booking_rooms: { include: { room: { include: { hotel: true } } } },
    },
  });

  if (
    !booking ||
    booking.status !== "CONFIRMED" ||
    booking.booking_rooms.length === 0
  ) {
    return <div className={classStyle}>Booking not found</div>;
  }

  return (
    <HotelBookingSuccess
      booking={{
        id: booking.id,
        currencySymbol: booking.currency_symbol,
        total: Number(booking.room_fee_total ?? 0),
        contactEmail: booking.contact_email,
        guestNames: booking.guests.map((g) => `${g.first_name} ${g.last_name}`),
        hotel: booking.booking_rooms[0].room.hotel,
        rooms: booking.booking_rooms.map((br) => ({
          id: br.id,
          roomType: br.room.room_type,
          checkin: br.checkin_time,
          checkout: br.checkout_time,
          bedCount: br.room.bed_count,
        })),
        paymentIntentId: booking.payment_intent_id ?? booking.id,
      }}
    />
  );
};;

export default HotelBookingSuccessPage;
