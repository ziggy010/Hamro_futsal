import { NextResponse } from "next/server";

/** Replaced by /api/admin/bookings/bill. Admin pages left open since then are told to refresh. */
export async function POST() {
  return NextResponse.json({ error: "Mark paid has been updated. Refresh the page and try again." }, { status: 409 });
}
