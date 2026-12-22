import { ReactNode } from "react";

// A short opacity-only fade on each page. It never delays the new page (the
// old one isn't kept around to fade out) and never uses transform, which would
// pin position: fixed children (the booking Continue bar) to the page.
export default function PageTransition({ children }: { children: ReactNode }) {
  return <div className="page-shell">{children}</div>;
}
