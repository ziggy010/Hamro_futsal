-- CreateTable: money from people who buy something without playing.
CREATE TABLE "OtherSale" (
    "id" TEXT NOT NULL,
    "saleDate" TIMESTAMP(3) NOT NULL,
    "amount" INTEGER NOT NULL,
    "paymentMethod" "PaymentMethod" NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OtherSale_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OtherSale_saleDate_idx" ON "OtherSale"("saleDate");
