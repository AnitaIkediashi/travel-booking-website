import { FlightListingWrapper } from "@/components/sections/flights/flight_listing_wrapper";
import { ensureFlights } from "@/create_data/flight_search";
import { queryFlightData } from "@/helpers/query_flights";
import { FlightSearchParams } from "@/types/flight_type";


const FlightListingPage = async ({ searchParams }: FlightSearchParams) => {
  const searchProps = await searchParams;
  const { from, to, depart, trip, return: returnDate } = searchProps;

  // Only for new searches. Pages that carry a token or bookingId skip this.
  if (from && to && depart) {
    const key = await ensureFlights({
      from: from.toUpperCase(),
      to: to.toUpperCase(),
      date: depart,
      returnDate: trip === "round-trip" ? returnDate : undefined,
    });
    if (!key) return <FlightListingWrapper data={[]} />; // unknown route, past date or bad return date
  }
  
  const data = await queryFlightData(searchProps);
  return <FlightListingWrapper data={data} />;
};
export default FlightListingPage