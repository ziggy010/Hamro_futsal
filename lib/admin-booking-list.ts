import { storedDateKey } from "./venue-time";

export type BookingView = "TODAY" | "UPCOMING" | "UNPAID" | "HISTORY" | "ALL" | "DATE";

type ListBooking = {
  bookingDate: string;
  createdAt: string;
  id: string;
  paymentStatus: string;
  status: string;
  customerName: string;
  customerPhone: string | null;
  slots: { startHour: number }[];
};

const activeStatuses = new Set(["PRIVATE_CONFIRMED", "OPEN_PENDING_FILL", "OPEN_CONFIRMED"]);

function priority(date: string, today: string) {
  return date === today ? 0 : date > today ? 1 : 2;
}

export function selectAdminBookings<T extends ListBooking>(
  bookings: T[],
  view: BookingView,
  today: string,
  search: string,
  selectedDay: string,
): T[] {
  const query = search.trim().toLowerCase();
  const sortView = query ? "ALL" : view;
  const selected = bookings.filter((booking) => {
    if (query) {
      return booking.customerName.toLowerCase().includes(query)
        || booking.customerPhone?.includes(query)
        || booking.id.toLowerCase().includes(query);
    }

    const date = storedDateKey(booking.bookingDate);
    if (view === "TODAY") return date === today;
    if (view === "UPCOMING") return date > today && activeStatuses.has(booking.status);
    if (view === "HISTORY") return date < today;
    if (view === "DATE") return date === selectedDay;
    // Future bookings are paid at the venue on the day, so they aren't "unpaid" yet.
    if (view === "UNPAID") return date <= today && booking.paymentStatus === "PENDING" && activeStatuses.has(booking.status);
    return true;
  });

  return selected.sort((a, b) => {
    const dateA = storedDateKey(a.bookingDate);
    const dateB = storedDateKey(b.bookingDate);
    if (sortView !== "TODAY" && sortView !== "DATE" && sortView !== "HISTORY") {
      const priorityDiff = priority(dateA, today) - priority(dateB, today);
      if (priorityDiff) return priorityDiff;
    }
    if (dateA !== dateB) {
      const futureFirst = sortView === "UPCOMING" || (sortView !== "HISTORY" && dateA > today && dateB > today);
      return futureFirst ? dateA.localeCompare(dateB) : dateB.localeCompare(dateA);
    }
    const hourA = Math.min(...a.slots.map((slot) => slot.startHour));
    const hourB = Math.min(...b.slots.map((slot) => slot.startHour));
    return hourA - hourB || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
  });
}
