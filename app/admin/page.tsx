import { redirect } from "next/navigation";

// The admin panel opens on Bookings (there is no separate dashboard).
export default function AdminHome() {
  redirect("/admin/bookings");
}
