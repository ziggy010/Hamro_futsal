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

test("customer suggestions match names and phones, saved customers first", async () => {
  const { matchCustomers, parseCustomerInput } = await import("../lib/customer-input");
  const entries = [
    { id: null, name: "Risab Walkin", phone: "9800000002", email: null },
    { id: "u1", name: "Risab Tajale", phone: "9800000001", email: null },
    { id: "u2", name: "Aarav Karisab", phone: "9811111111", email: null },
    { id: "u3", name: "Sita Rai", phone: "9822222222", email: null },
  ];
  assert.deepEqual(matchCustomers(entries, "risab").map((e) => e.name), ["Risab Tajale", "Risab Walkin", "Aarav Karisab"]);
  assert.deepEqual(matchCustomers(entries, "tajale").map((e) => e.name), ["Risab Tajale"]);
  assert.deepEqual(matchCustomers(entries, "98222").map((e) => e.name), ["Sita Rai"]);
  assert.deepEqual(matchCustomers(entries, "r"), []);
  assert.equal(parseCustomerInput({ name: "A", phone: "9800000000" }).ok, false);
  assert.equal(parseCustomerInput({ name: "Ram", phone: "12" }).ok, false);
  assert.deepEqual(parseCustomerInput({ name: " Ram  Thapa ", phone: "9800000000", email: "" }), {
    ok: true, value: { name: "Ram Thapa", phone: "9800000000", email: null },
  });
});

test("walk-in import makes one customer per phone, named after the latest booking", async () => {
  const { planWalkinImport, tidyName } = await import("../lib/walkin-import");
  const day = (d: number) => new Date(Date.UTC(2026, 11, d));
  const plan = planWalkinImport(
    [
      { customerName: "prasan", customerPhone: "9800000001", createdAt: day(1) },
      { customerName: "Prasan Shrestha", customerPhone: "980-000-0001", createdAt: day(5) },
      { customerName: "raki", customerPhone: "9800000002", createdAt: day(2) },
      { customerName: "Sita", customerPhone: "9811111111", createdAt: day(3) },
      { customerName: "No phone", customerPhone: null, createdAt: day(3) },
    ],
    [{ id: "u1", phone: "9811111111" }],
  );
  assert.deepEqual(plan.create.map((c) => [c.name, c.bookings, c.phoneVariants.length]), [["Prasan Shrestha", 2, 2], ["Raki", 1, 1]]);
  assert.deepEqual(plan.link, [{ userId: "u1", phoneVariants: ["9811111111"], bookings: 1 }]);
  assert.equal(plan.skipped, 1);
  // Someone deleted from the list stays off it, however their phone is typed.
  const booking = { customerName: "Prasan", customerPhone: "980-000-0001", createdAt: day(6) };
  assert.equal(planWalkinImport([booking], [], new Set(["9800000001"])).create.length, 0);
  assert.equal(planWalkinImport([booking], [], new Set(["9800000002"])).create.length, 1);
  assert.equal(tidyName("kushal/jimmy"), "Kushal/Jimmy");
  assert.equal(tidyName("Arush vai"), "Arush vai");
});
