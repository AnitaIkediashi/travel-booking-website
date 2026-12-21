-- AlterTable
ALTER TABLE "accounts" ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "used" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "booking_rooms_booking_id_idx" ON "booking_rooms"("booking_id");

-- CreateIndex
CREATE INDEX "guest_booking_id_idx" ON "guest"("booking_id");

-- CreateIndex
CREATE INDEX "guest_prices_room_id_guest_type_idx" ON "guest_prices"("room_id", "guest_type");

-- CreateIndex
CREATE INDEX "hotel_booking_status_hold_expires_at_idx" ON "hotel_booking"("status", "hold_expires_at");

-- CreateIndex
CREATE INDEX "hotels_city_idx" ON "hotels"("city");

-- CreateIndex
CREATE INDEX "hotels_state_idx" ON "hotels"("state");

-- CreateIndex
CREATE INDEX "hotels_country_idx" ON "hotels"("country");

-- CreateIndex
CREATE INDEX "reviews_hotel_id_idx" ON "reviews"("hotel_id");

-- CreateIndex
CREATE INDEX "rooms_hotel_id_idx" ON "rooms"("hotel_id");
