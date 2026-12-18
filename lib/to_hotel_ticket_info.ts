import type { HotelTicketInfo } from "@/components/sections/hotels/hotel_ticket";
import { getDate } from "@/helpers/convertNumberToTime";
import type { StayHistoryItem } from "@/lib/get_history";

const DAY_MS = 86_400_000;

export const toHotelTicketInfo = (
  booking: StayHistoryItem,
): HotelTicketInfo | null => {
  const first = booking.booking_rooms[0];
  if (!first) return null;

  const hotel = first.room.hotel;
  const rule = hotel.rules[0];

  const guestNames = booking.guests.map(
    (g) => `${g.first_name} ${g.last_name}`,
  );

  const location = [hotel.city, hotel.state, hotel.country]
    .filter(Boolean)
    .join(", ");

  return {
    hotelName: hotel.name,
    city: hotel.city,
    country: hotel.country,
    location,
    paymentIntentId: booking.payment_intent_id ?? booking.id,
    totalGuests: guestNames.length,
    totalRooms: booking.booking_rooms.length,
    totalPrice: Number(booking.room_fee_total ?? 0),
    currencySymbol: booking.currency_symbol,
    guestNames,
    roomDetails: booking.booking_rooms.map((r) => ({
      id: r.id,
      roomType: r.room.room_type,
      checkInDate: getDate(r.checkin_time),
      checkOutDate: getDate(r.checkout_time),
      checkInTime: rule?.checkin_time ?? "Available at check-in",
      checkOutTime: rule?.checkout_time ?? "Available at check-out",
      nights: Math.max(
        1,
        Math.round(
          (r.checkout_time.getTime() - r.checkin_time.getTime()) / DAY_MS,
        ),
      ),
      bedCount: r.room.bed_count,
    })),
  };
};
