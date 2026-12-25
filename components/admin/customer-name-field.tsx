"use client";

import { useId, useMemo, useState } from "react";
import { Phone, UserRound } from "lucide-react";
import { useAdminData } from "@/lib/use-admin-data";
import { matchCustomers, type DirectoryEntry } from "@/lib/customer-input";

const inputClass =
  "w-full rounded-[14px] border border-white/10 bg-white/[0.035] px-4 py-3 text-white outline-none transition focus:border-[#B8FF3B]";

/**
 * Customer name input for admin bookings. Typing two or more letters (or
 * digits of a phone) suggests saved customers and past walk-ins; tapping one
 * fills in their name and phone.
 */
export default function CustomerNameField({
  value,
  onChange,
  onPick,
}: {
  value: string;
  onChange: (value: string) => void;
  onPick: (entry: DirectoryEntry) => void;
}) {
  const { data } = useAdminData<{ entries: DirectoryEntry[] }>("/api/admin/customers/directory");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();

  const matches = useMemo(() => matchCustomers(data?.entries ?? [], value), [data, value]);
  const showList = open && matches.length > 0;

  const pick = (entry: DirectoryEntry) => {
    onPick(entry);
    setOpen(false);
  };

  return (
    <div className="relative">
      <input
        autoFocus
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(event) => {
          if (!showList) return;
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setActive((i) => (i + 1) % matches.length);
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((i) => (i - 1 + matches.length) % matches.length);
          } else if (event.key === "Enter") {
            event.preventDefault();
            pick(matches[active]);
          } else if (event.key === "Escape") {
            // Close only the suggestions, not the pop-up around them.
            event.stopPropagation();
            setOpen(false);
          }
        }}
        placeholder="Type a name or phone"
        autoComplete="off"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList ? `${listId}-${active}` : undefined}
        className={inputClass}
      />
      {showList && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Matching customers"
          className="absolute left-0 right-0 top-[calc(100%+6px)] z-20 overflow-hidden rounded-[14px] border border-white/10 bg-[#11161D] shadow-[0_18px_40px_rgba(0,0,0,0.45)]"
        >
          {matches.map((entry, index) => (
            <li
              key={`${entry.id ?? "guest"}-${entry.phone}`}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              onMouseDown={(event) => {
                event.preventDefault();
                pick(entry);
              }}
              onMouseEnter={() => setActive(index)}
              className={`flex cursor-pointer items-center gap-3 px-4 py-3 ${index === active ? "bg-white/[0.06]" : ""} ${index > 0 ? "border-t border-white/5" : ""}`}
            >
              <UserRound size={15} className="shrink-0 text-[#8190A3]" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] text-white">{entry.name}</span>
                <span className="mt-0.5 flex items-center gap-1.5 text-xs text-[#8190A3]">
                  <Phone size={11} aria-hidden="true" /> {entry.phone}
                </span>
              </span>
              <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${entry.id ? "border-[#B8FF3B]/30 text-[#B8FF3B]" : "border-white/10 text-[#8190A3]"}`}>
                {entry.id ? "Customer" : "Walk-in"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
