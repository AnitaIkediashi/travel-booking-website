import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { flightTicketInclude } from "@/lib/get_history";
import { toFlightTicketInfo } from "@/lib/to_flight_ticket_info";
import { FlightTicket } from "@/components/sections/flights/flight_ticket";

export default async function FlightBookingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) redirect("/");

  const booking = await prisma.booking.findFirst({
    where: { id, userId, status: "CONFIRMED" },
    include: flightTicketInclude,
  });
  if (!booking) notFound();

  const ticketInfo = toFlightTicketInfo(booking);
  if (!ticketInfo) notFound();

  return (
    <div className="h-auto lg:w-[77%] md:w-[80%] mx-auto px-8 md:px-0 pt-[115px] pb-10 font-montserrat">
      <FlightTicket ticketInfo={ticketInfo} />
    </div>
  );
}
