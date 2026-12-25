import { CONTACT_EMAIL, CONTACT_MAPS_URL, CONTACT_PHONE, CONTACT_WHATSAPP_HREF } from "./contact";
import { CLOSE_LABEL, OPEN_LABEL } from "./hours";
import { parseDateKey, storedDateKey } from "./venue-time";

export type EmailMessage = { html: string; text: string };

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char] || char);

export function emailConfigured() {
  const sender = process.env.EMAIL_FROM?.match(/@([^>\s]+)>?$/)?.[1]?.toLowerCase();
  return Boolean(process.env.RESEND_API_KEY && process.env.AUTH_URL && sender &&
    !["gmail.com", "yahoo.com", "outlook.com", "hotmail.com"].includes(sender));
}

export async function sendEmail(to: string, subject: string, message: EmailMessage, idempotencyKey?: string) {
  if (!emailConfigured()) throw new Error("EMAIL_NOT_CONFIGURED");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject, html: message.html, text: message.text }),
  });
  if (!response.ok) throw new Error(`EMAIL_SEND_FAILED_${response.status}`);
}

/* ── Layout ─────────────────────────────────────────────────────────────
   Email clients ignore most modern CSS, so everything is tables and inline
   styles. Images are served from the site itself (public/email/).

   The design is light by default. Apps that force dark mode (Gmail, Outlook)
   invert light emails cleanly but mangle dark ones, so light is the safe base.
   Apps that honour prefers-color-scheme (Apple Mail, iOS Mail) get a proper
   dark version through the sy-* classes below. */

const COLORS = {
  page: "#EEF1F4",
  card: "#FFFFFF",
  panel: "#F5F7F9",
  line: "#E1E6EB",
  text: "#0B0F14",
  body: "#3A4552",
  muted: "#66707D",
  accent: "#B8FF3B",
  accentInk: "#0B0F14",
  accentText: "#3D7A00",
  header: "#0B0F14",
};

const FONT = "'Geist', 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif";

const DARK_CSS = `
  @media (prefers-color-scheme: dark) {
    .sy-page { background: #0B0F14 !important; }
    .sy-card { background: #11161D !important; border-color: #232B36 !important; }
    .sy-panel { background: #171D26 !important; border-color: #232B36 !important; }
    .sy-line { border-color: #232B36 !important; }
    .sy-text { color: #F5F7FB !important; }
    .sy-body { color: #C9D2DC !important; }
    .sy-muted, .sy-muted a { color: #8190A3 !important; }
    .sy-accent { color: #B8FF3B !important; }
    .sy-ghost { background: #11161D !important; border-color: #2E3743 !important; }
    .sy-ghost a { color: #F5F7FB !important; }
  }`;

function siteUrl(path = "") {
  const base = (process.env.AUTH_URL || "https://www.strikeyard.com.np").replace(/\/+$/, "");
  return `${base}${path}`;
}

function button(href: string, label: string, variant: "primary" | "ghost" = "primary") {
  const primary = variant === "primary";
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="display:inline-table;margin:0 8px 10px 0;">
  <tr><td align="center" ${primary ? "" : 'class="sy-ghost" '}bgcolor="${primary ? COLORS.accent : COLORS.card}" style="border-radius:999px;${primary ? "" : `border:1px solid ${COLORS.line};`}">
    <a href="${escapeHtml(href)}" target="_blank" style="display:inline-block;padding:14px 26px;font-family:${FONT};font-size:15px;font-weight:600;line-height:1;color:${primary ? COLORS.accentInk : COLORS.text};text-decoration:none;border-radius:999px;">${escapeHtml(label)}</a>
  </td></tr>
</table>`;
}

function layout(options: { preheader: string; heroImage?: string; heroAlt?: string; body: string; brandRow?: boolean }) {
  const { preheader, heroImage, heroAlt = "", body, brandRow = true } = options;
  // A dark strip with the logo, for emails whose photo doesn't carry the brand.
  const brand = brandRow
    ? `<tr><td bgcolor="${COLORS.header}" style="background:${COLORS.header};padding:16px 24px;border-radius:20px 20px 0 0;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
          <td style="padding-right:12px;"><img src="${siteUrl("/email/logo.png")}" width="36" height="36" alt="" style="display:block;border:0;border-radius:9px;"></td>
          <td style="font-family:${FONT};">
            <div style="font-size:14px;font-weight:700;letter-spacing:0.08em;color:#F5F7FB;">STRIKE YARD</div>
            <div style="font-size:12px;color:#8190A3;padding-top:2px;">Futsal · Pickleball · Bhaktapur</div>
          </td>
        </tr></table>
      </td></tr>`
    : "";
  const heroRadius = brandRow ? "0" : "20px 20px 0 0";
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>Strike Yard</title>
<style>
  :root { color-scheme: light dark; supported-color-schemes: light dark; }
  @media (max-width: 620px) {
    .sy-pad { padding-left: 22px !important; padding-right: 22px !important; }
    .sy-title { font-size: 28px !important; }
  }
  ${DARK_CSS}
</style>
</head>
<body class="sy-page" style="margin:0;padding:0;background:${COLORS.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(preheader)}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="sy-page" bgcolor="${COLORS.page}" style="background:${COLORS.page};">
  <tr><td align="center" style="padding:28px 12px 40px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="sy-card" bgcolor="${COLORS.card}" style="max-width:600px;background:${COLORS.card};border:1px solid ${COLORS.line};border-radius:20px;">
      ${brand}
      ${heroImage ? `<tr><td style="padding:0;line-height:0;">
        <img src="${siteUrl(heroImage)}" width="600" alt="${escapeHtml(heroAlt)}" style="display:block;width:100%;max-width:600px;height:auto;border:0;border-radius:${heroRadius};">
      </td></tr>` : ""}
      <tr><td class="sy-pad sy-body" style="padding:34px 40px 36px;font-family:${FONT};color:${COLORS.body};font-size:15px;line-height:1.65;">
        ${body}
      </td></tr>
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">
      <tr><td align="center" class="sy-muted" style="padding:24px 16px 0;font-family:${FONT};font-size:12px;line-height:1.7;color:${COLORS.muted};">
        Strike Yard · Bhaktapur-10, Bhaktapur · Open daily ${OPEN_LABEL} to ${CLOSE_LABEL}<br>
        <a href="tel:${CONTACT_PHONE}" style="color:${COLORS.muted};text-decoration:underline;">${CONTACT_PHONE}</a> ·
        <a href="${CONTACT_WHATSAPP_HREF}" style="color:${COLORS.muted};text-decoration:underline;">WhatsApp</a> ·
        <a href="mailto:${CONTACT_EMAIL}" style="color:${COLORS.muted};text-decoration:underline;">${CONTACT_EMAIL}</a><br>
        <a href="${siteUrl()}" style="color:${COLORS.muted};text-decoration:underline;">strikeyard.com.np</a>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}

function eyebrow(text: string) {
  return `<div class="sy-accent" style="font-size:12px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:${COLORS.accentText};margin:0 0 10px;">${escapeHtml(text)}</div>`;
}

function title(text: string) {
  return `<h1 class="sy-title sy-text" style="margin:0 0 14px;font-family:${FONT};font-size:32px;line-height:1.15;font-weight:700;letter-spacing:-0.02em;color:${COLORS.text};">${text}</h1>`;
}

function muted(html: string, style = "") {
  return `<p class="sy-muted" style="margin:0;font-size:13px;color:${COLORS.muted};${style}">${html}</p>`;
}

/* ── Sign-up verification ───────────────────────────────────────────── */

export function verificationEmail(url: string): EmailMessage {
  const html = layout({
    preheader: "Confirm your email to start booking at Strike Yard.",
    heroImage: "/email/hero-brand.jpg",
    heroAlt: "Strike Yard: futsal, pickleball and beer garden",
    brandRow: false,
    body: `
      ${eyebrow("Welcome to Strike Yard")}
      ${title("Confirm your email")}
      <p style="margin:0 0 26px;">You're one tap away. Confirm this is your email and your account is ready to book futsal and pickleball.</p>
      ${button(url, "Verify email")}
      ${muted("This link expires in 24 hours. If the button doesn't work, copy this link into your browser:", "margin-top:18px;")}
      <p style="margin:6px 0 0;font-size:12px;line-height:1.5;word-break:break-all;"><a href="${escapeHtml(url)}" class="sy-body" style="color:${COLORS.body};">${escapeHtml(url)}</a></p>
      <div class="sy-line" style="margin-top:24px;padding-top:18px;border-top:1px solid ${COLORS.line};">
        ${muted("Didn't sign up? You can ignore this email; no account will be activated.")}
      </div>`,
  });
  const text = [
    "Welcome to Strike Yard",
    "",
    "Confirm your email to activate your account:",
    url,
    "",
    "This link expires in 24 hours. Didn't sign up? Ignore this email.",
    "",
    `Strike Yard · Bhaktapur-10, Bhaktapur · ${CONTACT_PHONE}`,
  ].join("\n");
  return { html, text };
}

/* ── Password reset ─────────────────────────────────────────────────── */

export function passwordResetEmail(url: string): EmailMessage {
  const html = layout({
    preheader: "Reset your Strike Yard password. The link works for 1 hour.",
    heroImage: "/email/hero-brand.jpg",
    heroAlt: "Strike Yard: futsal, pickleball and beer garden",
    brandRow: false,
    body: `
      ${eyebrow("Password reset")}
      ${title("Choose a new password")}
      <p style="margin:0 0 26px;">Someone asked to reset the password for your Strike Yard account. If it was you, choose a new one below.</p>
      ${button(url, "Reset password")}
      ${muted("This link works for 1 hour and only once. If the button doesn't work, copy this link into your browser:", "margin-top:18px;")}
      <p style="margin:6px 0 0;font-size:12px;line-height:1.5;word-break:break-all;"><a href="${escapeHtml(url)}" class="sy-body" style="color:${COLORS.body};">${escapeHtml(url)}</a></p>
      <div class="sy-line" style="margin-top:24px;padding-top:18px;border-top:1px solid ${COLORS.line};">
        ${muted("Didn't ask for this? Ignore this email; your password stays the same.")}
      </div>`,
  });
  const text = [
    "Reset your Strike Yard password",
    "",
    "Choose a new password here (works for 1 hour, once):",
    url,
    "",
    "Didn't ask for this? Ignore this email; your password stays the same.",
    "",
    `Strike Yard · Bhaktapur-10, Bhaktapur · ${CONTACT_PHONE}`,
  ].join("\n");
  return { html, text };
}

/* ── Booking confirmation ───────────────────────────────────────────── */

function hour12(hour: number) {
  const suffix = hour >= 12 && hour < 24 ? "PM" : "AM";
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h}:00 ${suffix}`;
}

type BookingEmailInput = {
  id: string;
  bookingDate: Date | string;
  totalPrice: number;
  user?: { name?: string | null } | null;
  slots: { startHour: number; endHour: number; activity: string; courtNumber: number }[];
};

export function bookingDetails(booking: Omit<BookingEmailInput, "user">) {
  const slots = [...booking.slots].sort((a, b) => a.startHour - b.startHour);
  const first = slots[0];
  const last = slots[slots.length - 1];
  const isPickleball = first?.activity === "PICKLEBALL";
  const venueDay = parseDateKey(storedDateKey(booking.bookingDate)) ?? new Date(booking.bookingDate);
  const date = venueDay.toLocaleDateString("en-GB", {
    weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  });
  const hours = slots.reduce((sum, slot) => sum + (slot.endHour - slot.startHour), 0);
  return {
    game: isPickleball ? "Pickleball" : "Futsal",
    label: isPickleball ? `Pickleball · Court ${first.courtNumber}` : "Futsal",
    date,
    time: first ? `${hour12(first.startHour)} – ${hour12(last.endHour)}` : "",
    duration: `${hours} hour${hours === 1 ? "" : "s"}`,
    total: `NPR ${booking.totalPrice.toLocaleString("en-US")}`,
    reference: booking.id.slice(-8).toUpperCase(),
  };
}

export function bookingEmail(booking: BookingEmailInput): EmailMessage {
  const d = bookingDetails(booking);
  const firstName = booking.user?.name?.trim().split(/\s+/)[0];
  const row = (label: string, value: string, strong = false) => `
    <tr>
      <td class="sy-muted sy-line" style="padding:12px 0;border-bottom:1px solid ${COLORS.line};font-size:13px;color:${COLORS.muted};width:38%;vertical-align:top;">${escapeHtml(label)}</td>
      <td class="sy-text sy-line" style="padding:12px 0;border-bottom:1px solid ${COLORS.line};font-size:15px;color:${COLORS.text};font-weight:${strong ? 700 : 500};text-align:right;">${escapeHtml(value)}</td>
    </tr>`;
  const tip = (n: string, text: string) => `
    <tr>
      <td class="sy-accent" style="width:28px;padding:6px 0;vertical-align:top;font-size:12px;font-weight:700;color:${COLORS.accentText};">${n}</td>
      <td class="sy-body" style="padding:6px 0;font-size:14px;color:${COLORS.body};">${text}</td>
    </tr>`;

  const html = layout({
    preheader: `${d.game} on ${d.date}, ${d.time}. See you on the pitch.`,
    heroImage: "/email/hero-pitch.jpg",
    heroAlt: "Football and boot on a floodlit pitch at night",
    body: `
      ${eyebrow("Booking confirmed")}
      ${title(`You're booked${firstName ? `, ${escapeHtml(firstName)}` : ""}.`)}
      <p style="margin:0 0 24px;">Your slot is held. Here are the details; show this email at the desk if you like.</p>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="sy-panel" bgcolor="${COLORS.panel}" style="background:${COLORS.panel};border:1px solid ${COLORS.line};border-radius:16px;">
        <tr><td style="padding:22px 24px 6px;">
          <div class="sy-muted" style="font-size:12px;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:${COLORS.muted};">${escapeHtml(d.label)}</div>
          <div class="sy-text" style="font-size:24px;font-weight:700;letter-spacing:-0.01em;color:${COLORS.text};padding-top:6px;">${escapeHtml(d.time)}</div>
          <div class="sy-body" style="font-size:15px;color:${COLORS.body};padding-top:2px;">${escapeHtml(d.date)}</div>
        </td></tr>
        <tr><td style="padding:8px 24px 14px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="font-family:${FONT};">
            ${row("Duration", d.duration)}
            ${row("Booking ref", d.reference)}
            <tr>
              <td class="sy-muted" style="padding:14px 0 6px;font-size:13px;color:${COLORS.muted};">Total, pay at venue</td>
              <td class="sy-text" style="padding:14px 0 6px;font-size:20px;color:${COLORS.text};font-weight:700;text-align:right;">${escapeHtml(d.total)}</td>
            </tr>
          </table>
        </td></tr>
      </table>

      <div style="padding-top:26px;">
        ${button(CONTACT_MAPS_URL, "Get directions")}
        ${button(siteUrl("/account"), "View my bookings", "ghost")}
      </div>

      <div class="sy-line" style="margin-top:22px;padding-top:20px;border-top:1px solid ${COLORS.line};">
        <div class="sy-text" style="font-size:14px;font-weight:600;color:${COLORS.text};margin-bottom:6px;">Good to know</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="font-family:${FONT};">
          ${tip("01", "Arrive 10 minutes early to change and warm up.")}
          ${tip("02", "Pay at the venue when you arrive, cash or card.")}
          ${tip("03", `Plans changed? Cancel from <a href="${siteUrl("/account")}" class="sy-text" style="color:${COLORS.text};">your account</a> up to 5 hours before the game.`)}
        </table>
      </div>`,
  });

  const text = [
    `You're booked${firstName ? `, ${firstName}` : ""}.`,
    "",
    d.label,
    `${d.date}, ${d.time} (${d.duration})`,
    `Total: ${d.total}, pay at venue`,
    `Booking ref: ${d.reference}`,
    "",
    `Directions: ${CONTACT_MAPS_URL}`,
    `Your bookings: ${siteUrl("/account")}`,
    "",
    "Arrive 10 minutes early. Cancel from your account up to 5 hours before the game.",
    "",
    `Strike Yard · Bhaktapur-10, Bhaktapur · ${CONTACT_PHONE}`,
  ].join("\n");
  return { html, text };
}

/* ── New-booking alert for the venue ────────────────────────────────── */

type VenueAlertInput = Omit<BookingEmailInput, "user"> & {
  customerName: string;
  customerPhone: string | null;
};

export function venueAlertEmail(booking: VenueAlertInput): EmailMessage & { subject: string } {
  const d = bookingDetails(booking);
  const name = booking.customerName.trim().replace(/\s+/g, " ") || "Customer";
  const phone = booking.customerPhone?.trim() ?? "";
  const digits = phone.replace(/\D/g, "");
  const whatsapp = digits.length === 10 ? `977${digits}` : digits;
  const adminUrl = siteUrl(`/admin/bookings?search=${encodeURIComponent(phone || name)}`);
  const shortDate = (parseDateKey(storedDateKey(booking.bookingDate)) ?? new Date(booking.bookingDate))
    .toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const heading = "New booking";
  const note = `${d.total}, to pay at the venue`;
  // The subject carries the essentials: it's what a phone notification shows.
  const subject = `${heading}: ${d.label}, ${shortDate}, ${d.time} (${name})`;

  const html = layout({
    preheader: `${name}${phone ? `, ${phone}` : ""}. ${note}`,
    body: `
      ${eyebrow(heading)}
      ${title(escapeHtml(d.time))}
      <p class="sy-text" style="margin:0;font-size:17px;font-weight:600;color:${COLORS.text};">${escapeHtml(d.date)}</p>
      <p style="margin:2px 0 22px;">${escapeHtml(d.label)} · ${escapeHtml(d.duration)}</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="sy-panel" bgcolor="${COLORS.panel}" style="background:${COLORS.panel};border:1px solid ${COLORS.line};border-radius:16px;">
        <tr><td style="padding:18px 22px;">
          <div class="sy-text" style="font-size:17px;font-weight:700;color:${COLORS.text};">${escapeHtml(name)}</div>
          <div class="sy-body" style="font-size:15px;color:${COLORS.body};">${escapeHtml(phone || "No phone number")}</div>
          <div class="sy-body" style="font-size:15px;color:${COLORS.body};padding-top:10px;">${escapeHtml(note)}</div>
          <div class="sy-muted" style="font-size:13px;color:${COLORS.muted};padding-top:2px;">Ref ${escapeHtml(d.reference)}</div>
        </td></tr>
      </table>
      <div style="padding-top:24px;">
        ${button(adminUrl, "Open in admin")}
        ${digits ? button(`tel:${phone.replace(/[^\d+]/g, "")}`, "Call", "ghost") : ""}
        ${digits ? button(`https://wa.me/${whatsapp}`, "WhatsApp", "ghost") : ""}
      </div>`,
  });
  const text = [
    heading,
    "",
    d.label,
    `${d.date}, ${d.time} (${d.duration})`,
    `${name}${phone ? `, ${phone}` : ""}`,
    note,
    `Ref: ${d.reference}`,
    "",
    `Open in admin: ${adminUrl}`,
  ].join("\n");
  return { subject, html, text };
}

/** Where new-booking alerts go: the public contact inbox unless overridden. */
export function venueAlertRecipient() {
  return process.env.BOOKING_ALERT_EMAIL?.trim() || CONTACT_EMAIL;
}

/** Tells the venue about a booking made online. Never throws. */
export async function sendVenueAlert(booking: VenueAlertInput) {
  if (!emailConfigured()) return;
  try {
    const { subject, ...message } = venueAlertEmail(booking);
    await sendEmail(venueAlertRecipient(), subject, message, `venue-booked-${booking.id}`);
  } catch (error) {
    console.error("VENUE_ALERT_EMAIL_ERROR", booking.id, error);
  }
}
