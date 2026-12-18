import { NextResponse } from "next/server";
import { AIRPORTS, type AirportCode } from "@/create_data/flight_catalog";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = (searchParams.get("query") ?? "").trim().toLowerCase();

  const airports = (Object.keys(AIRPORTS) as AirportCode[])
    .map((code) => ({
      airport_code: code,
      airport_name: AIRPORTS[code].name,
      city: AIRPORTS[code].city,
      country: AIRPORTS[code].country,
      image_url: null,
    }))
    .filter((airport) =>
      [
        airport.airport_code,
        airport.airport_name,
        airport.city,
        airport.country,
      ].some((value) => value.toLowerCase().includes(query)),
    );

  return NextResponse.json(airports);
}
