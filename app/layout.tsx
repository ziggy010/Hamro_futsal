import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Suspense } from "react";
import "./globals.css";
import AmbientBackdrop from "@/components/layout/ambient-backdrop";
import Navbar from "@/components/layout/navbar";
import Footer from "@/components/layout/footer";
import MobileBottomNav from "@/components/layout/mobile-bottom-nav";
import AdminSidebarNav from "@/components/admin/admin-sidebar-nav";
import { NavigationProgressProvider } from "@/components/layout/navigation-progress";
import Providers from "./providers";
import WebVitals from "@/components/layout/web-vitals";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Strike Yard",
  description:
    "Book your game at Strike Yard in Bhaktapur-10, Bhaktapur. Simple, fast, and built for players.",
  openGraph: {
    title: "Strike Yard",
    description: "Book futsal and pickleball courts at Strike Yard in Bhaktapur.",
    url: "/",
    siteName: "Strike Yard",
    type: "website",
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0B0F14",
};

// Font files live in app/fonts (Latin variable fonts, OFL licensed) so the
// build never has to download them from Google Fonts; a failed download there
// broke a production deploy.
const geist = localFont({
  src: "./fonts/geist-latin.woff2",
  weight: "100 900",
  variable: "--font-geist",
  display: "swap",
});
const jetbrainsMono = localFont({
  src: "./fonts/jetbrains-mono-latin.woff2",
  weight: "400 600",
  variable: "--font-jetbrains-mono",
  display: "swap",
});

function NavbarFallback() {
  return (
    <div className="container pt-3 md:pt-4">
      <div className="h-[72px] rounded-[24px] border border-white/10 bg-[rgba(10,14,19,0.86)] shadow-[0_10px_40px_rgba(0,0,0,0.22)] backdrop-blur-md md:h-[80px] md:rounded-[28px]" />
    </div>
  );
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geist.variable} ${jetbrainsMono.variable}`}>
      <body className="bg-[#0B0F14] text-white antialiased">
        <WebVitals />
        <NavigationProgressProvider>
          <AmbientBackdrop />
          <Providers>
            <div className="flex min-h-screen flex-col">
              <div className="flex-1">
                <Suspense fallback={<NavbarFallback />}>
                  <Navbar />
                </Suspense>
                {children}
              </div>
              <Footer />
              <Suspense fallback={null}>
                <MobileBottomNav />
                <AdminSidebarNav mobile />
              </Suspense>
            </div>
          </Providers>
        </NavigationProgressProvider>
      </body>
    </html>
  );
}
