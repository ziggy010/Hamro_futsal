-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'QR');

-- AlterTable: null for unpaid bookings and payments recorded before this existed.
ALTER TABLE "Booking" ADD COLUMN "paymentMethod" "PaymentMethod";
