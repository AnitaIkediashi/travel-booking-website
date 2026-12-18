import {
  Document,
  Page,
  View,
  Text,
  Image,
  StyleSheet,
} from "@react-pdf/renderer";
import { HotelTicketInfo } from "../sections/hotels/hotel_ticket";

const styles = StyleSheet.create({
  page: { padding: 28, fontSize: 10, color: "#112211" },
  card: {
    flexDirection: "row",
    borderWidth: 1,
    borderColor: "#EAEAEA",
    borderRadius: 12,
    marginBottom: 16,
  },
  left: {
    width: "28%",
    padding: 16,
    backgroundColor: "#EBF6F2",
    justifyContent: "space-between",
  },
  right: { flex: 1 },
  head: {
    padding: 16,
    backgroundColor: "#8dd3bb",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  body: { padding: 16, gap: 12 },
  label: { opacity: 0.6, fontSize: 8 },
  big: { fontSize: 14, fontWeight: 700 },
});

type Props = { ticketInfo: HotelTicketInfo; barcode: Buffer };

export const HotelTicketPdf = ({ ticketInfo, barcode }: Props) => (
  <Document title={`Reservation ${ticketInfo.hotelName}`}>
    {ticketInfo.roomDetails.map((room) => {
      return (
        <Page
          key={room.id}
          size="A4"
          orientation="landscape"
          style={styles.page}
        >
          <View style={styles.card}>
            <View style={styles.left}>
              <View>
                <Text style={styles.label}>Check-in</Text>
                <Text style={styles.big}>{room.checkInDate}</Text>
                <Text style={styles.label}>{room.checkInTime}</Text>
              </View>
              <View>
                <Text style={styles.label}>Check-out</Text>
                <Text style={styles.big}>{room.checkOutDate}</Text>
                <Text style={styles.label}>{room.checkOutTime}</Text>
              </View>
            </View>
            <View style={styles.right}>
              <View style={styles.head}>
                <Text style={styles.big}>
                  {ticketInfo.guestNames[0] ?? "Guest"}
                </Text>
                <Text>
                  {room.roomType} - {room.bedCount} bed
                  {room.bedCount === 1 ? "" : "s"}
                </Text>
              </View>
              <View style={styles.body}>
                <Text style={styles.big}>{ticketInfo.hotelName}</Text>
                <Text style={styles.label}>{ticketInfo.location}</Text>
                <Text>
                  {room.nights} night{room.nights === 1 ? "" : "s"} ·{" "}
                  {ticketInfo.totalGuests} guest
                  {ticketInfo.totalGuests === 1 ? "" : "s"}
                </Text>
                {/* eslint-disable-next-line jsx-a11y/alt-text */}
                <Image
                  src={{ data: barcode, format: "png" }}
                  style={{ width: 160, height: 40 }}
                />
              </View>
            </View>
          </View>
        </Page>
      );
    }
    )}
  </Document>
);
