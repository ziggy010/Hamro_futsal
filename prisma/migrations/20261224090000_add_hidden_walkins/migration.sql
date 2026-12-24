-- CreateTable: walk-ins the admin deleted from the "save as customers" list.
CREATE TABLE "HiddenWalkin" (
    "phone" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HiddenWalkin_pkey" PRIMARY KEY ("phone")
);
