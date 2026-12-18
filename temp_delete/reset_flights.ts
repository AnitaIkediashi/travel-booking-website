// Run ONCE to remove the fake data. This also deletes TEST flight bookings.
import { prisma } from "../lib/prisma";

async function main() {
  await prisma.data.deleteMany();
  await prisma.airlines.deleteMany();
  await prisma.airport.deleteMany();
}

main().finally(() => prisma.$disconnect());
