import test from "node:test";
import assert from "node:assert/strict";
import { bookingEmail, emailConfigured, verificationEmail } from "../lib/email";

test("public Gmail address cannot be treated as a configured Resend sender", () => {
  const oldKey = process.env.RESEND_API_KEY;
  const oldFrom = process.env.EMAIL_FROM;
  const oldUrl = process.env.AUTH_URL;
  process.env.RESEND_API_KEY = "test-key";
  process.env.EMAIL_FROM = "strikeyard01@gmail.com";
  process.env.AUTH_URL = "https://www.strikeyard.com.np";
  try {
    assert.equal(emailConfigured(), false);
    process.env.EMAIL_FROM = "Strike Yard <bookings@strikeyard.com.np>";
    assert.equal(emailConfigured(), true);
  } finally {
    if (oldKey === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = oldKey;
    if (oldFrom === undefined) delete process.env.EMAIL_FROM; else process.env.EMAIL_FROM = oldFrom;
    if (oldUrl === undefined) delete process.env.AUTH_URL; else process.env.AUTH_URL = oldUrl;
  }
});

test("verification message includes expiring action and escapes URL markup", () => {
  const { html, text } = verificationEmail('https://example.com/verify?token="bad"');
  assert.match(html, /24 hours/);
  assert.match(text, /https:\/\/example\.com\/verify/);
  assert.match(html, /&quot;bad&quot;/);
  assert.doesNotMatch(html, /token="bad"/);
});

test("confirmation lists activity, court, venue date, time range, payment and directions", () => {
  const { html, text } = bookingEmail({
    id: "cmbooking00ab12cd34",
    // Stored as UTC midnight of the venue day.
    bookingDate: new Date("2026-11-26T00:00:00.000Z"),
    totalPrice: 1600,
    user: { name: "Aarav <script> Shrestha" },
    slots: [
      { startHour: 20, endHour: 21, activity: "PICKLEBALL", courtNumber: 2 },
      { startHour: 19, endHour: 20, activity: "PICKLEBALL", courtNumber: 2 },
    ],
  });
  assert.match(html, /Pickleball · Court 2/);
  assert.match(html, /Thursday, 26 November 2026/);
  assert.match(html, /7:00 PM – 9:00 PM/);
  assert.match(html, /2 hours/);
  assert.match(html, /NPR 1,600/);
  assert.match(html, /maps\.app\.goo\.gl/);
  assert.match(html, /You're booked, Aarav\./);
  assert.doesNotMatch(html, /<script>/);
  assert.match(text, /7:00 PM – 9:00 PM/);
});

test("CSV cells are quoted and can't run as spreadsheet formulas", async () => {
  const { csvCell, toCsv } = await import("../lib/csv");
  assert.equal(csvCell('He said "hi", then left'), '"He said ""hi"", then left"');
  assert.equal(csvCell("=HYPERLINK(\"x\")"), "\"'=HYPERLINK(\"\"x\"\")\"");
  assert.equal(csvCell(null), "");
  assert.ok(toCsv([["a", 1]]).startsWith("\uFEFFa,1"));
});

test("reminder email names the game and time", async () => {
  const { reminderEmail } = await import("../lib/email");
  const { html, text } = reminderEmail({
    id: "booking_reminder_1",
    bookingDate: "2026-12-26T00:00:00.000Z",
    totalPrice: 1200,
    user: { name: "Aarav Shrestha" },
    slots: [{ startHour: 7, endHour: 8, activity: "FUTSAL", courtNumber: 1 }],
  });
  assert.match(html, /See you tomorrow, Aarav\./);
  assert.match(text, /7:00 AM – 8:00 AM/);
});
