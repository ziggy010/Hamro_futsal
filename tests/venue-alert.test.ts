import test from "node:test";
import assert from "node:assert/strict";
import { sendVenueAlert, venueAlertEmail } from "../lib/email";
import { CONTACT_EMAIL } from "../lib/contact";

const booking = {
  id: "cmbooking00ab12cd34",
  bookingDate: new Date("2026-12-26T00:00:00.000Z"),
  totalPrice: 2400,
  customerName: "Aarav <b>\nShrestha",
  customerPhone: "9800000001",
  slots: [
    { startHour: 20, endHour: 21, activity: "FUTSAL", courtNumber: 1 },
    { startHour: 19, endHour: 20, activity: "FUTSAL", courtNumber: 1 },
  ],
};

test("new booking alert puts the game, day, time and name in the subject", () => {
  const { subject, html, text } = venueAlertEmail(booking);
  assert.match(subject, /^New booking: Futsal, Sat,? 26 Dec, 7:00 PM – 9:00 PM \(Aarav <b> Shrestha\)$/);
  assert.match(text, /NPR 2,400, to pay at the venue/);
  assert.match(html, /tel:9800000001/);
  assert.match(html, /wa\.me\/9779800000001/);
  assert.match(html, /admin\/bookings\?search=9800000001/);
  assert.doesNotMatch(html, /Aarav <b>/);
});

test("alert copes without a phone number", () => {
  const { html, text } = venueAlertEmail({ ...booking, customerPhone: null });
  assert.match(text, /Aarav/);
  assert.doesNotMatch(html, />Call<|wa\.me\/"/);
});

test("alerts go to the venue inbox, and a failed send never breaks the booking", async (t) => {
  const keys = ["RESEND_API_KEY", "EMAIL_FROM", "AUTH_URL", "BOOKING_ALERT_EMAIL"] as const;
  const old = keys.map((key) => process.env[key]);
  const sent: { to: string[]; key: string }[] = [];
  let status = 200;
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    sent.push({ to: JSON.parse(init.body as string).to, key: (init.headers as Record<string, string>)["Idempotency-Key"] });
    return new Response("{}", { status });
  });
  t.mock.method(console, "error", () => {});
  try {
    delete process.env.RESEND_API_KEY;
    await sendVenueAlert(booking);
    assert.equal(sent.length, 0);

    process.env.RESEND_API_KEY = "test-key";
    process.env.EMAIL_FROM = "Strike Yard <bookings@strikeyard.com.np>";
    process.env.AUTH_URL = "https://www.strikeyard.com.np";
    delete process.env.BOOKING_ALERT_EMAIL;
    await sendVenueAlert(booking);
    assert.deepEqual(sent[0], { to: [CONTACT_EMAIL], key: `venue-booked-${booking.id}` });

    process.env.BOOKING_ALERT_EMAIL = "desk@example.com";
    status = 500;
    await sendVenueAlert(booking);
    assert.deepEqual(sent[1], { to: ["desk@example.com"], key: `venue-booked-${booking.id}` });
  } finally {
    keys.forEach((key, i) => { if (old[i] === undefined) delete process.env[key]; else process.env[key] = old[i]; });
  }
});
