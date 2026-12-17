import {
  Document,
  Image,
  Page,
  StyleSheet,
  Text,
  View,
} from "@react-pdf/renderer";
import { TicketInfoProps } from "../sections/flights/flight_ticket";

const s = StyleSheet.create({
  page: { padding: 32, fontSize: 11, color: "#112211" },
  title: { fontSize: 18, marginBottom: 4 },
  card: {
    marginTop: 16,
    padding: 16,
    border: "1pt solid #8DD3BB",
    borderRadius: 8,
    gap: 6,
  },
  big: { fontSize: 16 },
  barcode: { marginTop: 24, width: 220, height: 50 },
});

export const FlightTicketPdf = ({
  ticketInfo,
  barcode,
}: {
  ticketInfo: TicketInfoProps;
  barcode: Buffer;
}) => (
  <Document>
    {ticketInfo.passengerNames.map((name, i) => (
      <Page key={i} size="A4" style={s.page}>
        <Text style={s.title}>{name}</Text>
        <Text>
          {ticketInfo.departCity} to {ticketInfo.arriveCity} |{" "}
          {ticketInfo.cabin} class | Seat{" "}
          {ticketInfo.passengerSeats[i]?.seatNo ?? "Not assigned"}
        </Text>

        {ticketInfo.segmentDetails.map((seg, j) => (
          <View key={j} style={s.card} wrap={false}>
            <Text style={s.big}>
              {seg.departAirportCode} {seg.departTime} -{" "}
              {seg.arrivalAirportCode} {seg.arrivalTime}
            </Text>
            <Text>
              {seg.dateToDepart} | {seg.stopLabel}
            </Text>
            <Text>
              {seg.carrier} {seg.flightNumber} | Gate {seg.gateType}
            </Text>
          </View>
        ))}
        {/* eslint-disable-next-line jsx-a11y/alt-text */}
        <Image src={barcode} style={s.barcode} />
      </Page>
    ))}
  </Document>
);
