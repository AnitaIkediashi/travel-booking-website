import "dotenv/config";
import { prisma } from "../lib/prisma";
import { prewarmFlights } from "./create_ten_days_flight_ahead";
import { cleanupExpiredFlights } from "./flight_search";

async function main() {
  const removed = await cleanupExpiredFlights();
  console.info(`Removed ${removed.count} expired flight batches`);
  await prewarmFlights(10);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
