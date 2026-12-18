import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { stayInclude } from "@/lib/get_history";
import { toHotelTicketInfo } from "@/lib/to_hotel_ticket_info";
import { HotelTicketPdf } from "@/components/pdf/hotel_ticket_pdf"; 
import { renderToBuffer } from "@react-pdf/renderer";
import bwipjs from "bwip-js/node";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) return new Response("Unauthorized", { status: 401 });

  const booking = await prisma.hotelBooking.findFirst({
    where: { id, userId, status: { in: ["CONFIRMED", "COMPLETED"] } },
    include: stayInclude,
  });
  if (!booking) return new Response("Not found", { status: 404 });

  const ticketInfo = toHotelTicketInfo(booking);
  if (!ticketInfo) return new Response("Not found", { status: 404 });

  const hotelName = ticketInfo.hotelName
  const first = ticketInfo.roomDetails[0];

  const barcode = await bwipjs.toBuffer({
    bcid: "code128",
    text: ticketInfo.paymentIntentId,
    scale: 3,
    height: 10,
  });

  const pdf = await renderToBuffer(
    <HotelTicketPdf ticketInfo={ticketInfo} barcode={barcode} />,
  );

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="hotel-ticket-reservation-${booking.payment_intent_id}-${first.checkInDate}-${hotelName}.pdf"`,
    },
  });
}
