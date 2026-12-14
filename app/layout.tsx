import type { Metadata, Viewport } from "next";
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

export const metadata: Metadata = {
  metadataBase: new URL("https://strikeyard.vercel.app"),
  title: "Strike Yard",
  description:
    "Book your game at Strike Yard in Bhaktapur-10, Bhaktapur. Simple, fast, and built for players.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Strike Yard",
    description: "Book futsal and pickleball courts at Strike Yard in Bhaktapur.",
    url: "/",
    siteName: "Strike Yard",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0B0F14",
};

function NavbarFallback() {
  return (
    <div className="container pt-3 md:pt-4">
      <div className="h-[72px] rounded-[24px] border border-white/10 bg-[rgba(10,14,19,0.72)] shadow-[0_10px_40px_rgba(0,0,0,0.22)] backdrop-blur-2xl md:h-[80px] md:rounded-[28px]" />
    </div>
  );
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
      </head>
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
