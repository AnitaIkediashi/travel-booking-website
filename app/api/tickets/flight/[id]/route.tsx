import { getServerSession } from "next-auth";
import { renderToBuffer } from "@react-pdf/renderer";
import bwipjs from "bwip-js/node";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { flightTicketInclude } from "@/lib/get_history";
import { FlightTicketPdf } from "@/components/pdf/flight_ticket_pdf";
import { toFlightTicketInfo } from "@/lib/to_flight_ticket_info";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) return new Response("Unauthorized", { status: 401 });

  const booking = await prisma.booking.findFirst({
    where: { id, userId, status: "CONFIRMED" },
    include: flightTicketInclude,
  });
  if (!booking) return new Response("Not found", { status: 404 });

  const ticketInfo = toFlightTicketInfo(booking);
  if (!ticketInfo) return new Response("Not found", { status: 404 });

  const barcode = await bwipjs.toBuffer({
    bcid: "code128",
    text: ticketInfo.paymentIntentId,
    scale: 3,
    height: 10,
  });

  const pdf = await renderToBuffer(
    <FlightTicketPdf ticketInfo={ticketInfo} barcode={barcode} />,
  );

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="flight-ticket-${booking.payment_intent_id}-${ticketInfo.segmentDetails[0]?.dateToDepart}-${ticketInfo.segmentDetails[0]?.departAirportCode}-${ticketInfo.segmentDetails[0]?.arrivalAirportCode}.pdf"`,
    },
  });
}
