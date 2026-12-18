import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { stayInclude } from "@/lib/get_history";
import { DownloadTicketButton } from "@/components/sections/accounts/download_ticket_button";
import { Price } from "@/components/currency/currency";
import { getDate } from "@/helpers/convertNumberToTime";

const stayDate = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
const clock = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "UTC",
});

const Detail = ({ label, value }: { label: string; value: string }) => (
  <div>
    <dt className="text-xs opacity-60">{label}</dt>
    {label === "Total Price" ? (
      <Price amount={parseFloat(value)} className="font-semibold" />
    ) : (
      <dd className="font-semibold">{value}</dd>
    )}
  </div>
);

export default async function HotelBookingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) redirect("/");

  const booking = await prisma.hotelBooking.findFirst({
    where: { id, userId, status: { in: ["CONFIRMED", "COMPLETED"] } },
    include: stayInclude,
  });
  if (!booking) notFound();

  const rooms = booking.booking_rooms;
  const first = rooms[0];
  if (!first) notFound();

  const hotel = first.room.hotel;
  const totalPrice = first.room.price_breakdown?.total_amount
  const rule = hotel.rules[0];
  const thumb = hotel.thumb_nails[0];
  const checkout = rooms.reduce(
    (latest, r) => (r.checkout_time > latest ? r.checkout_time : latest),
    first.checkout_time,
  );

  const checkinDate = getDate(first.checkin_time);

  return (
    <main className="h-auto lg:w-[77%] md:w-[80%] mx-auto px-8 md:px-0 pt-[115px] pb-10 font-montserrat">
      <Link
        href="/account-flow"
        className="text-sm underline hover:font-semibold"
      >
        ‹ Back to bookings
      </Link>

      <article className="overflow-hidden rounded-sm bg-white shadow-light mt-4">
        {thumb && (
          <div className="relative h-56">
            <Image
              src={thumb}
              alt={hotel.name}
              fill
              sizes="(max-width: 768px) 100vw, 768px"
              className="object-cover"
            />
          </div>
        )}

        <div className="space-y-6 p-6">
          <header>
            <h1 className="text-2xl font-bold">{hotel.name}</h1>
            <p className="text-sm opacity-60">Booking ID: {booking.id}</p>
          </header>

          <dl className="grid grid-cols-2 gap-4">
            <Detail
              label="Check-In"
              value={stayDate.format(first.checkin_time)}
            />
            <Detail label="Check Out" value={stayDate.format(checkout)} />
            <Detail
              label="Check-in time"
              value={rule?.checkin_time ?? clock.format(first.checkin_time)}
            />
            <Detail
              label="Check-out time"
              value={rule?.checkout_time ?? clock.format(checkout)}
            />
            <Detail label="Rooms" value={String(rooms.length)} />
            <Detail label="Status" value={booking.status} />
            <Detail label="Total Price" value={totalPrice?.toString() ?? "0"} />
          </dl>

          <DownloadTicketButton
            href={`/api/tickets/hotel/${booking.id}`}
            fileName={`hotel-ticket-reservation-${booking.payment_intent_id}-${checkinDate}-${hotel.name}.pdf`}
            className="inline-flex h-12 items-center rounded-sm bg-mint-green-100 px-4 text-xs font-medium"
          />
        </div>
      </article>
    </main>
  );
}
