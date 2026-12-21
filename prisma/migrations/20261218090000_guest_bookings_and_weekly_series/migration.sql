-- Keep customer-facing booking details when an account is removed.
ALTER TABLE "Booking" ADD COLUMN "customerName" TEXT NOT NULL DEFAULT 'Customer';
ALTER TABLE "Booking" ADD COLUMN "customerPhone" TEXT;
ALTER TABLE "Booking" ADD COLUMN "seriesId" TEXT;

UPDATE "Booking" AS booking
SET "customerName" = customer."name",
    "customerPhone" = customer."phone"
FROM "User" AS customer
WHERE booking."userId" = customer."id";

ALTER TABLE "Booking" ALTER COLUMN "userId" DROP NOT NULL;
ALTER TABLE "Booking" DROP CONSTRAINT "Booking_userId_fkey";
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Booking_seriesId_idx" ON "Booking"("seriesId");
