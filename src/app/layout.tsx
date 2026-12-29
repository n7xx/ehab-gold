import type { Metadata, Viewport } from "next";
import { Amiri, IBM_Plex_Sans_Arabic, Cormorant_Garamond, Inter } from "next/font/google";
import "./azahar-font.css";
import "./globals.css";

// Headings: Amiri, the naskh face in the spirit of the Al-Azhar font the
// owner chose. Body stays IBM Plex Sans Arabic.
const amiri = Amiri({
  subsets: ["arabic"],
  weight: ["700"],
  preload: false,
  variable: "--font-display-ar-next",
  display: "swap",
});

const ibmPlexArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["400", "700"],
  variable: "--font-body-ar-next",
  display: "swap",
});

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["600", "700"],
  preload: false,
  variable: "--font-display-en-next",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  preload: false,
  variable: "--font-body-en-next",
  display: "swap",
});

const siteUrl = process.env.APP_URL || "https://ehab-gold.vercel.app";
const isDemo = process.env.DEMO_MODE === "true";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#12100c",
  colorScheme: "light",
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  applicationName: "EHAB GOLD",
  title: {
    default: "قصر مجوهرات إيهاب وأخواته | EHAB GOLD",
    template: "%s | EHAB GOLD",
  },
  description:
    "قصر مجوهرات إيهاب وأخواته في مصر: ذهب ومشغولات وشبكة عروسة وسبائك وجنيهات ذهب بأسعار واضحة تشمل الوزن والعيار والمصنعية.",
  keywords: [
    "أسعار الذهب اليوم",
    "سعر الذهب عيار 21",
    "سعر الذهب عيار 18",
    "شراء ذهب أون لاين في مصر",
    "خواتم ذهب",
    "شبكة عروسة",
    "سبائك ذهب",
    "جنيهات ذهب",
    "مجوهرات إيهاب وأخواته",
  ],
  authors: [{ name: "EHAB GOLD" }],
  creator: "EHAB GOLD",
  publisher: "EHAB GOLD",
  category: "jewelry",
  robots: isDemo
    ? { index: false, follow: false }
    : { index: true, follow: true, googleBot: { index: true, follow: true } },
  alternates: {
    canonical: "/eg/ar",
    languages: { "ar-EG": "/eg/ar", "en-EG": "/eg/en" },
  },
  icons: {
    icon: [
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  manifest: "/manifest.webmanifest",
  openGraph: {
    type: "website",
    locale: "ar_EG",
    alternateLocale: ["en_EG"],
    url: siteUrl,
    siteName: "EHAB GOLD",
    title: "قصر مجوهرات إيهاب وأخواته | EHAB GOLD",
    description: "ذهب ومجوهرات وسبائك بأسعار واضحة تشمل الوزن والعيار والمصنعية.",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "EHAB GOLD" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "EHAB GOLD | قصر مجوهرات إيهاب وأخواته",
    description: "ذهب ومجوهرات وسبائك بأسعار واضحة تشمل الوزن والعيار والمصنعية.",
    images: ["/og-image.png"],
  },
  other: {
    "apple-mobile-web-app-title": "EHAB GOLD",
    "mobile-web-app-capable": "yes",
  },
};

const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "JewelryStore",
  name: "قصر مجوهرات إيهاب وأخواته",
  alternateName: "EHAB GOLD",
  url: siteUrl,
  logo: `${siteUrl}/icon-512.png`,
  image: `${siteUrl}/og-image.png`,
  currenciesAccepted: "EGP",
  paymentAccepted: "Cash, Credit Card",
  areaServed: { "@type": "Country", name: "Egypt" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="ar"
      dir="rtl"
      className={`${amiri.variable} ${ibmPlexArabic.variable} ${cormorant.variable} ${inter.variable}`}
      suppressHydrationWarning
    >
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
        />
        {children}
      </body>
    </html>
  );
}
