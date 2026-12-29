import type { Metadata } from "next";
import { Noto_Naskh_Arabic, IBM_Plex_Sans_Arabic, Cormorant_Garamond, Inter } from "next/font/google";
import "./globals.css";

const notoNaskh = Noto_Naskh_Arabic({
  subsets: ["arabic"],
  weight: ["500", "600", "700"],
  variable: "--font-display-ar",
  display: "swap",
});

const ibmPlexArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body-ar",
  display: "swap",
});

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display-en",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body-en",
  display: "swap",
});

export const metadata: Metadata = {
  title: "قصر مجوهرات إيهاب وأخواته | EHAB GOLD",
  description: "منصة قصر مجوهرات إيهاب وأخواته لشراء الذهب والمشغولات والشبكة والسبائك بشفافية السعر والوزن والمصنعية. نسخة تجريبية للعرض.",
  robots: { index: false, follow: false }, // Demo environment must not be indexed (Section 22)
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="ar"
      dir="rtl"
      className={`${notoNaskh.variable} ${ibmPlexArabic.variable} ${cormorant.variable} ${inter.variable}`}
      suppressHydrationWarning
    >
      <body>{children}</body>
    </html>
  );
}
