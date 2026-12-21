import { prisma } from "../src/lib/prisma";

async function main() {
  if (!process.argv.includes("--confirm-delete-customers")) {
    throw new Error("Pass --confirm-delete-customers to remove non-admin accounts.");
  }

  const result = await prisma.$transaction(async (tx) => {
    const bookingsBefore = await tx.booking.count();
    const adminsBefore = await tx.user.count({ where: { role: "ADMIN" } });
    if (adminsBefore === 0) throw new Error("No admin account found; refusing cleanup.");

    // Pick up bookings created by the old app during the deployment window.
    await tx.$executeRaw`
      UPDATE "Booking" AS booking
      SET "customerName" = CASE
            WHEN booking."customerName" = 'Customer' THEN customer."name"
            ELSE booking."customerName"
          END,
          "customerPhone" = COALESCE(booking."customerPhone", customer."phone")
      FROM "User" AS customer
      WHERE booking."userId" = customer."id"
        AND customer."role" = 'USER'
    `;

    const deleted = await tx.user.deleteMany({ where: { role: "USER" } });
    const bookingsAfter = await tx.booking.count();
    const adminsAfter = await tx.user.count({ where: { role: "ADMIN" } });
    if (bookingsAfter !== bookingsBefore || adminsAfter !== adminsBefore) {
      throw new Error("Cleanup changed booking or admin counts; rolled back.");
    }
    return { deletedCustomers: deleted.count, preservedBookings: bookingsAfter, admins: adminsAfter };
  }, { timeout: 60000 });

  console.log(JSON.stringify(result));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
