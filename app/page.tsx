import type { Metadata } from "next";
import HomeClient from "@/components/home/home-client";
import { CONTACT_EMAIL, CONTACT_MAPS_URL, CONTACT_PHONE } from "@/lib/contact";
import { CLOSE_HOUR, OPEN_HOUR } from "@/lib/hours";
import { SITE_URL } from "@/lib/site";
import { lowestPrice } from "@/lib/pricing";
import { getPriceSettings } from "@/lib/price-settings";

// Prices come from the database; re-read them at most every 10 minutes
// (saving prices in admin refreshes this page straight away).
export const revalidate = 600;

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

// Business details for search engines (opening hours, phone, location).
const venueSchema = {
  "@context": "https://schema.org",
  "@type": "SportsActivityLocation",
  name: "Strike Yard",
  description: "Futsal, pickleball and beer garden in Bhaktapur. Book courts online.",
  url: SITE_URL,
  image: `${SITE_URL}/opengraph-image.jpg`,
  telephone: `+977${CONTACT_PHONE}`,
  email: CONTACT_EMAIL,
  hasMap: CONTACT_MAPS_URL,
  address: {
    "@type": "PostalAddress",
    streetAddress: "Bhaktapur-10",
    addressLocality: "Bhaktapur",
    addressCountry: "NP",
  },
  openingHoursSpecification: [
    {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
      opens: `${String(OPEN_HOUR).padStart(2, "0")}:00`,
      closes: `${CLOSE_HOUR}:00`,
    },
  ],
};

export default async function HomePage() {
  const settings = await getPriceSettings();
  const prices = {
    futsal: lowestPrice(settings, "FUTSAL"),
    pickleball: lowestPrice(settings, "PICKLEBALL"),
    from: lowestPrice(settings),
  };
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(venueSchema) }}
      />
      <HomeClient prices={prices} />
    </>
  );
}
