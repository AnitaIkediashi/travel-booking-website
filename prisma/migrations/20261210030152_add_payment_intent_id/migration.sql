/*
  Warnings:

  - A unique constraint covering the columns `[payment_intent_id]` on the table `hotel_booking` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "hotel_booking" ADD COLUMN     "payment_intent_id" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "hotel_booking_payment_intent_id_key" ON "hotel_booking"("payment_intent_id");
