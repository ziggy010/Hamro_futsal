// Validation for customers added by the venue admin.
export type CustomerInput = { name: string; phone: string; email: string | null };

export function normalizePhone(value: unknown) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

export function isValidPhone(phone: string) {
  return /^[0-9+\-\s]{7,15}$/.test(phone) && (phone.match(/\d/g)?.length ?? 0) >= 7;
}

export function parseCustomerInput(body: unknown):
  | { ok: true; value: CustomerInput }
  | { ok: false; error: string } {
  const input = (body ?? {}) as Record<string, unknown>;
  const name = typeof input.name === "string" ? input.name.trim().replace(/\s+/g, " ") : "";
  const phone = normalizePhone(input.phone);
  const rawEmail = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";

  if (name.length < 2 || name.length > 80) return { ok: false, error: "Enter the customer's name" };
  if (!isValidPhone(phone)) return { ok: false, error: "Enter a valid phone number" };
  if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
    return { ok: false, error: "Enter a valid email, or leave it empty" };
  }
  return { ok: true, value: { name, phone, email: rawEmail || null } };
}

export type DirectoryEntry = {
  /** Set for saved customers; guests from past bookings have none. */
  id: string | null;
  name: string;
  phone: string;
  email: string | null;
};

/** Suggestions for a typed name or phone: starts-with matches first, then contains. */
export function matchCustomers(entries: DirectoryEntry[], query: string, limit = 6) {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const digits = q.replace(/\D/g, "");
  const score = (entry: DirectoryEntry) => {
    const name = entry.name.toLowerCase();
    const phoneDigits = entry.phone.replace(/\D/g, "");
    if (name.startsWith(q) || name.split(" ").some((part) => part.startsWith(q))) return 0;
    if (digits.length >= 3 && phoneDigits.startsWith(digits)) return 0;
    if (name.includes(q)) return 1;
    if (digits.length >= 3 && phoneDigits.includes(digits)) return 1;
    return -1;
  };
  return entries
    .map((entry) => ({ entry, s: score(entry) }))
    .filter((item) => item.s >= 0)
    .sort((a, b) => a.s - b.s || Number(b.entry.id !== null) - Number(a.entry.id !== null) || a.entry.name.localeCompare(b.entry.name))
    .slice(0, limit)
    .map((item) => item.entry);
}
