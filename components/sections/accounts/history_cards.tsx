import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import type { FlightHistoryItem, StayHistoryItem } from "@/lib/get_history";
import { TimeIcon } from "@/components/icons/time";
import { BuildingSingleIcon } from "@/components/icons/building_single";
import { CalenderIcon } from "@/components/icons/calender";
import { WideSeatTypeIcon } from "@/components/icons/wide_seat_type";
import { DownloadTicketButton } from "./download_ticket_button";
import { LinkArrow } from "./link-arrow";
import { getDate } from "@/helpers/convertNumberToTime";

// Dates are shown exactly as stored (UTC), with no timezone shift
const shortDate = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "2-digit",
  year: "2-digit",
  timeZone: "UTC",
});
const stayDate = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const clock = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "UTC",
});

const formatDuration = (mins: number) =>
  `${Math.floor(mins / 60)}h ${mins % 60}m`;

const Meta = ({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon?: ReactNode;
}) => (
  <div className="flex items-center gap-2">
    <span className="flex size-7 shrink-0 items-center justify-center rounded-sm bg-mint-green-40">
      {icon}
    </span>
    <div className="leading-tight">
      <p className="text-[10px] opacity-60">{label}</p>
      <p className="text-sm font-semibold">{value}</p>
    </div>
  </div>
);

const cardClass =
  "flex flex-col md:flex-row md:items-center gap-4 md:gap-6 rounded-sm bg-white p-4 shadow-light";
const downloadClass =
  "h-12 flex items-center rounded-sm bg-mint-green-100 px-4 text-xs font-medium";
const arrowClass =
  "flex size-12 items-center justify-center rounded-sm border border-mint-green-100";

export const FlightCard = ({ booking }: { booking: FlightHistoryItem }) => {
  const segments = booking.flightOffer.segments;
  const first = segments[0];
  const last = segments[segments.length - 1];
  if (!first || !last) return null;

  const carrier = first.marketingCarrier;
  const gate = first.legs[0]?.departure_gate?.gate_number;
  const seats = booking.seats.map((s) => s.seat_number).join(", ");
  // assumes `duration` is stored in minutes
  const totalMins = segments.reduce((sum, s) => sum + s.duration, 0);

  const departDate = getDate(first.departure_time);
  const departCode = first.departure_airport_code;
  const arrivalCode = last.arrival_airport_code;

  return (
    <li className={cardClass}>
      <div className="relative size-14 shrink-0 overflow-hidden rounded-sm border border-mint-green-100">
        <Image
          src={carrier.logo}
          alt={carrier.name}
          fill
          sizes="56px"
          className="object-contain p-2"
        />
      </div>

      <div className="flex items-center gap-4">
        <div>
          <p className="text-xs opacity-60">
            {first.departure_airports.city}({first.departure_airport_code})
          </p>
          <p className="font-semibold">{clock.format(first.departure_time)}</p>
        </div>
        <span className="h-px w-4 bg-current" />
        <div>
          <p className="text-xs opacity-60">
            {last.arrival_airports.city}({last.arrival_airport_code})
          </p>
          <p className="font-semibold">{clock.format(last.arrival_time)}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-6 gap-y-2 md:border-l md:pl-6">
        <Meta
          label="Date"
          value={shortDate.format(first.departure_time).replaceAll("/", "-")}
          icon={<CalenderIcon />}
        />
        <Meta
          label="Gate"
          value={gate ?? "TBA"}
          icon={<BuildingSingleIcon />}
        />
        <Meta
          label="Flight time"
          value={formatDuration(totalMins)}
          icon={<TimeIcon />}
        />
        <Meta
          label="Seat no."
          value={seats || "TBA"}
          icon={<WideSeatTypeIcon fillColor="#8DD3BB" />}
        />
      </div>

      <div className="flex items-center gap-3 md:ml-auto">
        <DownloadTicketButton
          href={`/api/tickets/flight/${booking.id}`}
          fileName={`flight-ticket-${booking.payment_intent_id}-${departDate}-${departCode}-${arrivalCode}.pdf`}
          className={downloadClass}
        />
        <Link
          href={`/account-flow/flight/${booking.id}`}
          aria-label="View flight details"
          className={arrowClass}
        >
          <LinkArrow />
        </Link>
      </div>
    </li>
  );
};

export const StayCard = ({ booking }: { booking: StayHistoryItem }) => {
  const rooms = booking.booking_rooms;
  const first = rooms[0];
  if (!first) return null;

  const hotel = first.room.hotel;
  const rule = hotel.rules[0];
  const checkout = rooms.reduce(
    (latest, r) => (r.checkout_time > latest ? r.checkout_time : latest),
    first.checkout_time,
  );
  const thumb = hotel.thumb_nails[0];

  const checkinDate = getDate(first.checkin_time);

  return (
    <li className={cardClass}>
      <div className="relative size-14 shrink-0 overflow-hidden rounded-sm border border-mint-green-100">
        {thumb && (
          <Image
            src={thumb}
            alt={hotel.name}
            fill
            sizes="56px"
            className="object-cover"
          />
        )}
      </div>

      <div className="flex items-center gap-4">
        <div>
          <p className="text-xs opacity-60">Check-In</p>
          <p className="font-semibold">{stayDate.format(first.checkin_time)}</p>
        </div>
        <span className="h-px w-4 bg-current" />
        <div>
          <p className="text-xs opacity-60">Check Out</p>
          <p className="font-semibold">{stayDate.format(checkout)}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-6 gap-y-2 md:border-l border-l-mint-green-70 md:pl-6">
        <Meta
          label="Check-in time"
          value={rule?.checkin_time ?? clock.format(first.checkin_time)}
          icon={<TimeIcon />}
        />
        <Meta
          label="Room no."
          value="On arrival"
          icon={<BuildingSingleIcon />}
        />
        <Meta
          label="Check-out time"
          value={rule?.checkout_time ?? clock.format(checkout)}
          icon={<TimeIcon />}
        />
      </div>

      <div className="flex items-center gap-3 md:ml-auto">
        <DownloadTicketButton
          href={`/api/tickets/hotel/${booking.id}`}
          fileName={`hotel-ticket-reservation-${booking.payment_intent_id}-${checkinDate}-${hotel.name}.pdf`}
          className={downloadClass}
        />
        <Link
          href={`/account-flow/hotel/${booking.id}`}
          aria-label="View stay details"
          className={arrowClass}
        >
          <LinkArrow />
        </Link>
      </div>
    </li>
  );
};
