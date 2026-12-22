"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { prefetchAdminData } from "@/lib/use-admin-data";
import {
  CalendarClock,
  LayoutDashboard,
  ReceiptText,
  ShieldCheck,
  Tag,
  UsersRound,
} from "lucide-react";

const adminLinks = [
  {
    title: "Dashboard",
    description: "Venue pulse and watchlist",
    href: "/admin",
    data: "/api/bookings",
    icon: LayoutDashboard,
  },
  {
    title: "Bookings",
    description: "Reservations and payments",
    href: "/admin/bookings",
    data: "/api/bookings",
    icon: CalendarClock,
  },
  {
    title: "Customers",
    description: "Visits and lifetime spend",
    href: "/admin/customers",
    data: "/api/admin/customers",
    icon: UsersRound,
  },
  {
    title: "Slots",
    description: "Availability and venue bookings",
    href: "/admin/slots",
    icon: ShieldCheck,
  },
  {
    title: "Sales",
    description: "Revenue and collection",
    href: "/admin/sales",
    data: "/api/admin/sales",
    icon: ReceiptText,
  },
  {
    title: "Prices",
    description: "Hourly and peak rates",
    href: "/admin/prices",
    data: "/api/admin/prices",
    icon: Tag,
  },
];

type Props = { mobile?: boolean };

// Start loading a screen's data when its link is hovered, focused or touched,
// so it's usually ready by the time the page opens.
function warm(link: (typeof adminLinks)[number]) {
  if ("data" in link && link.data) prefetchAdminData(link.data);
}

export default function AdminSidebarNav({ mobile = false }: Props) {
  const pathname = usePathname();
  // Bookings feed the dashboard and the bookings screen: load them early.
  useEffect(() => {
    if (pathname.startsWith("/admin")) prefetchAdminData("/api/bookings");
  }, [pathname]);

  if (mobile && !pathname.startsWith("/admin")) return null;

  if (mobile) {
    return (
      <nav
        aria-label="Admin navigation"
        data-admin-bottom-nav
        className="fixed inset-x-0 bottom-0 z-[70] border-t border-white/10 bg-[#070B0F] shadow-[0_-18px_50px_rgba(0,0,0,0.34)] xl:hidden"
        style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto grid max-w-xl grid-cols-6 gap-0.5 px-1.5 pt-2">
          {adminLinks.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                onTouchStart={() => warm(link)}
                onFocus={() => warm(link)}
                className="min-w-0 rounded-[18px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
              >
                <span
                  className={`relative flex transition-transform duration-100 active:scale-95 min-h-[58px] flex-col items-center justify-center gap-1 rounded-[18px] border px-1 ${active ? "border-[#B8FF3B]/20 bg-[#B8FF3B]/[0.09] text-[#B8FF3B]" : "border-transparent text-[#8B99AA]"}`}
                >
                  <link.icon size={20} strokeWidth={active ? 2.3 : 1.8} aria-hidden="true" />
                  <span className="max-w-full truncate text-[10px] leading-none font-medium tracking-[-0.02em]">
                    {link.title}
                  </span>
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    );
  }

  return (
    <div
      style={{
        border: "1px solid var(--line)",
        borderRadius: "20px",
        background: "var(--bg-soft)",
        overflow: "hidden",
      }}
    >
      {/* Header */}
      <div style={{ padding: "1.25rem 1.375rem", borderBottom: "1px solid var(--line)" }}>
        <span
          style={{
            fontFamily: "var(--f-mono)",
            fontSize: "10px",
            letterSpacing: "0.14em",
            textTransform: "uppercase",
            color: "var(--fg-dim)",
          }}
        >
          Admin
        </span>
        <p
          style={{
            fontSize: "17px",
            fontWeight: 600,
            color: "var(--fg)",
            letterSpacing: "-0.025em",
            marginTop: "0.375rem",
          }}
        >
          Navigation
        </p>
      </div>

      {/* Links */}
      <div style={{ padding: "0.5rem" }}>
        {adminLinks.map((link) => {
          const active = pathname === link.href;
          return (
            <Link
              key={link.href}
              href={link.href}
              onMouseEnter={() => warm(link)}
              onFocus={() => warm(link)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.75rem",
                padding: "0.75rem 0.875rem",
                borderRadius: "14px",
                background: active ? "rgba(184,255,59,0.06)" : "transparent",
                textDecoration: "none",
                transition: "background .15s",
              }}
            >
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: "10px",
                  border: `1px solid ${active ? "rgba(184,255,59,0.28)" : "var(--line)"}`,
                  background: active ? "rgba(184,255,59,0.05)" : "transparent",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: active ? "var(--accent)" : "var(--fg-dim)",
                  flexShrink: 0,
                  transition: "border-color .15s, color .15s",
                }}
              >
                <link.icon size={15} />
              </div>
              <div>
                <p
                  style={{
                    fontSize: "14px",
                    fontWeight: 500,
                    color: active ? "var(--accent)" : "var(--fg)",
                    lineHeight: 1.3,
                    transition: "color .15s",
                  }}
                >
                  {link.title}
                </p>
                <p style={{ fontSize: "11px", color: "var(--fg-dim)", marginTop: 2 }}>
                  {link.description}
                </p>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
