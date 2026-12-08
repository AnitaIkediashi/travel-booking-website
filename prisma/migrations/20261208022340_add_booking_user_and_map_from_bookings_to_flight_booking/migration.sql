/*
  Warnings:

  - You are about to drop the `bookings` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "bookings" DROP CONSTRAINT "bookings_flight_offer_id_fkey";

-- DropForeignKey
ALTER TABLE "passengers" DROP CONSTRAINT "passengers_booking_id_fkey";

-- DropForeignKey
ALTER TABLE "seats" DROP CONSTRAINT "seats_booking_id_fkey";

-- AlterTable
ALTER TABLE "hotel_booking" ADD COLUMN     "userId" TEXT;

-- DropTable
DROP TABLE "bookings";

-- CreateTable
CREATE TABLE "flight_booking" (
    "id" TEXT NOT NULL,
    "flight_offer_id" TEXT NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "total_travelers" INTEGER NOT NULL,
    "hold_expires_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "contact_email" TEXT,
    "contact_phone" TEXT,
    "seat_fees_total" DECIMAL(10,2) DEFAULT 0,
    "adults" INTEGER NOT NULL DEFAULT 1,
    "children" INTEGER NOT NULL DEFAULT 0,
    "infants" INTEGER NOT NULL DEFAULT 0,
    "payment_intent_id" TEXT,
    "userId" TEXT,

    CONSTRAINT "flight_booking_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "flight_booking_payment_intent_id_key" ON "flight_booking"("payment_intent_id");

-- CreateIndex
CREATE INDEX "flight_booking_userId_idx" ON "flight_booking"("userId");

-- CreateIndex
CREATE INDEX "hotel_booking_userId_idx" ON "hotel_booking"("userId");

-- AddForeignKey
ALTER TABLE "seats" ADD CONSTRAINT "seats_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "flight_booking"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flight_booking" ADD CONSTRAINT "flight_booking_flight_offer_id_fkey" FOREIGN KEY ("flight_offer_id") REFERENCES "flight_offers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flight_booking" ADD CONSTRAINT "flight_booking_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "passengers" ADD CONSTRAINT "passengers_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "flight_booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hotel_booking" ADD CONSTRAINT "hotel_booking_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
