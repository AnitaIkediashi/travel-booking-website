import dayjs from "dayjs";
import { destinationsFrom, type AirportCode } from "./flight_catalog";
import { ensureFlights } from "./flight_search";

// Airports whose outgoing one-way flights are created ahead of time.
// More origins means many more rows, so keep this short while developing.
const ORIGINS: AirportCode[] = ["LOS", "ABV"];

// Creates one-way flights for the next `days` days. Safe to run repeatedly:
// searches that already exist are skipped.
export async function prewarmFlights(days = 10) {
  for (let offset = 0; offset < days; offset++) {
    const date = dayjs().add(offset, "day").format("YYYY-MM-DD");
    for (const from of ORIGINS) {
      for (const to of destinationsFrom(from)) {
        try {
          await ensureFlights({ from, to, date });
        } catch (error) {
          console.error(`Failed ${from}-${to} ${date}:`, error);
        }
      }
    }
    console.info(`Done ${date}`);
  }
}
