"use client";

import { reloadAdminData, useAdminData } from "@/lib/use-admin-data";
import { useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  UserRound,
} from "lucide-react";
import StatePanel from "@/components/ui/state-panel";
import type { DirectoryEntry } from "@/lib/customer-input";

type Customer = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  createdAt: string;
  bookingCount: number;
  noShowCount: number;
  paidBookingCount: number;
  lifetimeSpend: number;
  lastBookingAt: string | null;
  favoriteActivity: "FUTSAL" | "PICKLEBALL" | null;
};

type CustomerResponse = {
  success: boolean;
  customers: Customer[];
  summary: {
    totalCustomers: number;
    returningCustomers: number;
    repeatNoShowCustomers: number;
    totalBookings: number;
    lifetimeRevenue: number;
  };
};

function formatDate(value: string | null) {
  if (!value) return "No bookings yet";
  return new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function AdminCustomersPage() {
  const { data, loading, error, refresh: fetchCustomers, mutate } =
    useAdminData<CustomerResponse>("/api/admin/customers");
  const [search, setSearch] = useState("");
  const [noShowsOnly, setNoShowsOnly] = useState(false);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", email: "" });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmingId, setConfirmingId] = useState("");
  const [deletingId, setDeletingId] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const { data: directory, refresh: refreshDirectory } =
    useAdminData<{ entries: DirectoryEntry[] }>("/api/admin/customers/directory");
  const walkinCount = directory?.entries.filter((entry) => !entry.id).length ?? 0;
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState("");

  const importWalkins = async () => {
    setImporting(true);
    setImportError("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/customers/import", { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || "Import failed");
      setNotice(`Saved ${json.created} customer${json.created === 1 ? "" : "s"} and linked ${json.linkedBookings} past booking${json.linkedBookings === 1 ? "" : "s"}. Edit any names below.`);
      await Promise.all([fetchCustomers(), refreshDirectory()]);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Import failed");
    } finally {
      setImporting(false);
    }
  };
  const [editingId, setEditingId] = useState("");
  const [editForm, setEditForm] = useState({ name: "", phone: "", email: "" });
  const [editError, setEditError] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const startEdit = (customer: Customer) => {
    setEditingId(customer.id);
    setEditForm({ name: customer.name, phone: customer.phone ?? "", email: customer.email ?? "" });
    setEditError("");
    setConfirmingId("");
    setNotice("");
  };

  const saveEdit = async (event: React.FormEvent, customer: Customer) => {
    event.preventDefault();
    setSavingEdit(true);
    setEditError("");
    try {
      const res = await fetch(`/api/admin/customers/${customer.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editForm),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || "Failed to save changes");
      mutate((current) => ({
        ...current,
        customers: current.customers.map((c) => (c.id === customer.id ? { ...c, ...json.customer } : c)),
      }));
      setNotice(
        customer.email && json.customer.email !== customer.email
          ? `Saved ${json.customer.name}. They'll need "Forgot password?" once to sign in with the new email.`
          : `Saved ${json.customer.name}.`,
      );
      setEditingId("");
      reloadAdminData("/api/admin/customers/directory");
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Failed to save changes");
    } finally {
      setSavingEdit(false);
    }
  };

  const closeForm = () => {
    setAdding(false);
    setForm({ name: "", phone: "", email: "" });
    setFormError("");
  };

  const addCustomer = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setFormError("");
    try {
      const res = await fetch("/api/admin/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || "Failed to add customer");
      setNotice(`Added ${json.customer.name}.`);
      closeForm();
      await fetchCustomers();
      reloadAdminData("/api/admin/customers/directory");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to add customer");
    } finally {
      setSaving(false);
    }
  };

  const deleteCustomer = async (customer: Customer) => {
    setDeletingId(customer.id);
    setDeleteError("");
    try {
      const res = await fetch(`/api/admin/customers/${customer.id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || "Failed to delete customer");
      mutate((current) => ({
        ...current,
        customers: current.customers.filter((c) => c.id !== customer.id),
        summary: { ...current.summary, totalCustomers: current.summary.totalCustomers - 1 },
      }));
      setNotice(`Deleted ${customer.name}. Their bookings are still in your records.`);
      setConfirmingId("");
      void fetchCustomers();
      reloadAdminData("/api/admin/customers/directory");
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Failed to delete customer");
    } finally {
      setDeletingId("");
    }
  };

  const filteredCustomers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (data?.customers ?? []).filter((customer) =>
      (!noShowsOnly || customer.noShowCount > 0) &&
      (!query ||
        [customer.name, customer.phone, customer.email].some((value) =>
          value?.toLowerCase().includes(query),
        )),
    );
  }, [data, search, noShowsOnly]);

  const stats = [
    { label: "Customers", value: data?.summary.totalCustomers ?? 0 },
    { label: "Returning", value: data?.summary.returningCustomers ?? 0 },
    { label: "Repeat no-shows", value: data?.summary.repeatNoShowCustomers ?? 0 },
    {
      label: "Lifetime collected",
      value: `NPR ${(data?.summary.lifetimeRevenue ?? 0).toLocaleString()}`,
    },
  ];

  return (
    <main className="min-h-screen pb-20">
      <section className="container py-8 md:py-12">
        <div>
          <span className="eyebrow">Admin</span>
          <h1 className="mt-4 text-[clamp(2rem,4.5vw,3.8rem)] font-bold leading-[0.96] tracking-[-0.055em] text-white">
            Customers.
          </h1>
          <p className="mt-4 max-w-[56ch] text-base leading-7 text-[var(--fg-3)]">
            See who books most often, how to reach them, and the amount they have
            actually spent at Strike Yard.
          </p>
          {!adding && (
            <button type="button" className="btn btn-primary btn-sm mt-5" onClick={() => { setAdding(true); setNotice(""); }}>
              <Plus size={15} aria-hidden="true" /> Add customer
            </button>
          )}
        </div>

        {adding && (
          <form onSubmit={addCustomer} className="mt-6 max-w-[720px] rounded-[20px] border border-[var(--line)] bg-[var(--bg-soft)] p-5 md:p-6">
            <h2 className="text-base font-semibold tracking-[-0.02em] text-white">Add customer</h2>
            <p className="mt-1 text-[13px] leading-5 text-[var(--fg-dim)]">
              For regulars who book by phone. Earlier bookings made with this phone number are added to their history.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <label className="grid gap-1.5 text-xs text-[var(--fg-dim)]">
                Name
                <input autoFocus required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Full name" autoComplete="off" className="rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5 text-[15px] text-white outline-none transition focus:border-[var(--accent)]" />
              </label>
              <label className="grid gap-1.5 text-xs text-[var(--fg-dim)]">
                Phone
                <input required type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="98XXXXXXXX" autoComplete="off" className="rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5 text-[15px] text-white outline-none transition focus:border-[var(--accent)]" />
              </label>
              <label className="grid gap-1.5 text-xs text-[var(--fg-dim)]">
                Email (optional)
                <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="name@example.com" autoComplete="off" className="rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5 text-[15px] text-white outline-none transition focus:border-[var(--accent)]" />
              </label>
            </div>
            {formError && <p role="alert" className="mt-3 text-[13px] text-red-300">{formError}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="submit" className="btn btn-primary btn-sm" disabled={saving || !form.name.trim() || !form.phone.trim()}>
                {saving ? "Adding…" : "Add customer"}
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={closeForm} disabled={saving}>Cancel</button>
            </div>
          </form>
        )}

        {walkinCount > 0 && !adding && (
          <div className="mt-6 flex max-w-[720px] flex-wrap items-center justify-between gap-3 rounded-[20px] border border-[var(--line)] bg-[var(--bg-soft)] px-5 py-4">
            <p className="text-[14px] leading-6 text-[var(--fg-3)]">
              <span className="font-semibold text-white">{walkinCount} walk-in{walkinCount === 1 ? "" : "s"}</span> from past venue bookings {walkinCount === 1 ? "isn't" : "aren't"} saved as {walkinCount === 1 ? "a customer" : "customers"}.
            </p>
            <button type="button" className="btn btn-ghost btn-sm" onClick={importWalkins} disabled={importing}>
              {importing ? "Saving…" : "Save as customers"}
            </button>
            {importError && <p role="alert" className="w-full text-[13px] text-red-300">{importError}</p>}
          </div>
        )}

        {notice && (
          <p role="status" className="mt-5 max-w-[720px] rounded-[14px] border border-[#B8FF3B]/20 bg-[#B8FF3B]/5 px-4 py-3 text-sm text-[#D9FF9E]">{notice}</p>
        )}

        <div>
          <div className="mt-8 grid grid-cols-2 border-y border-[var(--line)] lg:grid-cols-4">
            {stats.map((stat, index) => (
              <div
                key={stat.label}
                className={`border-[var(--line)] py-4 ${index % 2 === 1 ? "pl-4" : "pr-4"} ${index > 1 ? "border-t border-[var(--line)] lg:border-t-0" : ""} ${index > 0 ? "lg:border-l lg:pl-5" : ""}`}
              >
                <span className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--fg-dim)]">
                  {stat.label}
                </span>
                <span className="mt-2 block font-mono text-[clamp(1.15rem,2.3vw,1.8rem)] font-semibold tracking-[-0.04em] text-white tabular-nums">
                  {stat.value}
                </span>
              </div>
            ))}
          </div>
        </div>

        {error ? (
          <div className="mt-6">
            <StatePanel
              variant="error"
              eyebrow="Couldn't load customers"
              title="Customer insights are temporarily unavailable"
              text={error}
              actions={
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    void fetchCustomers();
                  }}
                >
                  Try again
                </button>
              }
            />
          </div>
        ) : null}

        <div>
          <div className="mt-6 overflow-hidden rounded-[20px] border border-[var(--line)] bg-[var(--bg-soft)]">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] px-5 py-5 md:px-7">
              <div>
                <span className="eyebrow">Customer directory</span>
                <p className="mt-1 text-base font-semibold tracking-[-0.025em] text-white">
                  {filteredCustomers.length} customer{filteredCustomers.length === 1 ? "" : "s"}
                </p>
              </div>
              <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <button
                type="button"
                aria-pressed={noShowsOnly}
                onClick={() => setNoShowsOnly((value) => !value)}
                className={`rounded-full border px-3.5 py-2 text-[13px] transition ${noShowsOnly ? "border-[#FB923C]/60 bg-[#FB923C]/10 text-[#FB923C]" : "border-[var(--line)] text-[var(--fg-dim)] hover:text-white"}`}
              >
                Has no-shows
              </button>
              <div className="relative w-full sm:w-[320px]">
                <Search
                  size={14}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--fg-dim)]"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search name, phone, or email"
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] py-2.5 pl-9 pr-3 text-sm text-white outline-none transition focus:border-[var(--accent)]"
                />
              </div>
              </div>
            </div>

            <div className="px-5 md:px-7">
              {loading ? (
                <div className="py-8">
                  <StatePanel
                    variant="loading"
                    title="Building customer histories"
                    text="Calculating bookings and collected spend."
                    className="rounded-[20px] p-5 shadow-none"
                  />
                </div>
              ) : filteredCustomers.length === 0 ? (
                <div className="py-8">
                  <StatePanel
                    title={search || noShowsOnly ? "No customers match these filters" : "No customers yet"}
                    text={noShowsOnly ? "No customer has a no-show on record." : search ? "Try a different name, phone number, or email." : "Customers will appear here after their first account or venue booking."}
                    className="rounded-[20px] p-5 shadow-none"
                  />
                </div>
              ) : (
                filteredCustomers.map((customer) => editingId === customer.id ? (
                  <form
                    key={customer.id}
                    onSubmit={(event) => saveEdit(event, customer)}
                    className="border-t border-[var(--line)] py-5 first:border-t-0"
                  >
                    <p className="text-[15px] font-semibold tracking-[-0.02em] text-white">Edit {customer.name}</p>
                    <div className="mt-3 grid gap-3 sm:grid-cols-3">
                      {([
                        ["name", "Name", "text"],
                        ["phone", "Phone", "tel"],
                        ["email", "Email (optional)", "email"],
                      ] as const).map(([field, label, type]) => (
                        <label key={field} className="grid gap-1.5 text-xs text-[var(--fg-dim)]">
                          {label}
                          <input
                            type={type}
                            autoFocus={field === "name"}
                            required={field !== "email"}
                            value={editForm[field]}
                            onChange={(e) => setEditForm({ ...editForm, [field]: e.target.value })}
                            autoComplete="off"
                            className="rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5 text-[15px] text-white outline-none transition focus:border-[var(--accent)]"
                          />
                        </label>
                      ))}
                    </div>
                    {editError && <p role="alert" className="mt-3 text-[13px] text-red-300">{editError}</p>}
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button type="submit" className="btn btn-primary btn-sm" disabled={savingEdit || !editForm.name.trim() || !editForm.phone.trim()}>
                        {savingEdit ? "Saving…" : "Save changes"}
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingId("")} disabled={savingEdit}>Cancel</button>
                    </div>
                  </form>
                ) : (
                  <article
                    key={customer.id}
                    className="grid gap-5 border-t border-[var(--line)] py-5 first:border-t-0 lg:grid-cols-[minmax(220px,1.2fr)_minmax(190px,0.9fr)_repeat(2,minmax(110px,0.55fr))_auto] lg:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[var(--line)] text-[var(--fg-dim)]">
                          <UserRound size={15} />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[15px] font-semibold tracking-[-0.02em] text-white">
                            {customer.name}
                          </p>
                          <p className="mt-1 text-xs text-[var(--fg-dim)]">
                            Customer since {formatDate(customer.createdAt)}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <p className="flex items-center gap-2 text-xs text-[var(--fg-3)]">
                        <Phone size={12} className="text-[var(--fg-dim)]" />
                        {customer.phone || "No phone"}
                      </p>
                      <p className="flex items-center gap-2 text-xs text-[var(--fg-3)]">
                        <Mail size={12} className="text-[var(--fg-dim)]" />
                        <span className="truncate">{customer.email || "No email"}</span>
                      </p>
                    </div>

                    <div>
                      <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--fg-dim)]">Bookings</span>
                      <p className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">
                        {customer.bookingCount}
                      </p>
                      <p className="mt-1 text-[11px] text-[var(--fg-dim)]">
                        {customer.paidBookingCount} paid
                      </p>
                      {customer.noShowCount > 0 && (
                        <p
                          className={`mt-1.5 inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold ${customer.noShowCount >= 2 ? "border-[#FB923C]/50 text-[#FB923C]" : "border-[var(--line)] text-[var(--fg-3)]"}`}
                        >
                          {customer.noShowCount >= 2 ? `Repeat no-show · ${customer.noShowCount}` : "1 no-show"}
                        </p>
                      )}
                    </div>

                    <div>
                      <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--fg-dim)]">Spent</span>
                      <p className="mt-1 font-mono text-[15px] font-semibold text-[var(--accent)] tabular-nums">
                        NPR {customer.lifetimeSpend.toLocaleString()}
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 text-[11px] text-[var(--fg-dim)]">
                        <CalendarDays size={11} /> {formatDate(customer.lastBookingAt)}
                      </p>
                    </div>

                    {confirmingId === customer.id ? (
                      <div className="flex flex-col gap-2 rounded-[14px] border border-red-400/25 bg-red-400/5 p-3 lg:max-w-[260px]">
                        <p className="text-[13px] leading-5 text-[var(--fg-3)]">
                          Delete {customer.name}?{customer.bookingCount > 0 ? ` Their ${customer.bookingCount === 1 ? "booking stays" : `${customer.bookingCount} bookings stay`} in your records.` : ""}{customer.email ? " They won't be able to sign in." : ""}
                        </p>
                        {deleteError && <p role="alert" className="text-[12px] text-red-300">{deleteError}</p>}
                        <div className="flex gap-2">
                          <button type="button" onClick={() => deleteCustomer(customer)} disabled={deletingId === customer.id} className="rounded-full border border-red-400/50 bg-red-400/10 px-3.5 py-1.5 text-[13px] font-semibold text-red-300 transition hover:bg-red-400/20 disabled:opacity-50">
                            {deletingId === customer.id ? "Deleting…" : "Delete"}
                          </button>
                          <button type="button" onClick={() => { setConfirmingId(""); setDeleteError(""); }} disabled={deletingId === customer.id} className="btn btn-ghost btn-sm">Keep</button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/admin/bookings?search=${encodeURIComponent(customer.phone || customer.email || customer.name)}`}
                          className="btn btn-ghost btn-sm w-fit"
                        >
                          View bookings
                        </Link>
                        <button
                          type="button"
                          onClick={() => startEdit(customer)}
                          aria-label={`Edit ${customer.name}`}
                          title="Edit customer"
                          className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--line)] text-[var(--fg-dim)] transition hover:border-[var(--accent)] hover:text-white"
                        >
                          <Pencil size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => { setConfirmingId(customer.id); setDeleteError(""); setNotice(""); setEditingId(""); }}
                          aria-label={`Delete ${customer.name}`}
                          title="Delete customer"
                          className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--line)] text-[var(--fg-dim)] transition hover:border-red-400/50 hover:text-red-300"
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </article>
                ))
              )}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
