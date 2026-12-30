import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StoreProvider } from "@/components/StoreProvider";
import { SiteShell } from "@/components/SiteShell";
import { getFreshRateSnapshot } from "@/services/gold/price-refresh";
import { getLocale, getMarket } from "@/lib/format";
import { getSetting } from "@/lib/store-service";
import { cleanPublicAnnouncement } from "@/lib/presentation";
import { refreshTablesFromPostgres } from "@/lib/pg-sync";

export const dynamic = "force-dynamic";

const MARKETS = new Set(["eg", "sa"]);
const LOCALES = new Set(["ar", "en"]);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ market: string; locale: string }>;
}): Promise<Metadata> {
  const { market, locale } = await params;
  const isAr = locale === "ar";
  return {
    alternates: {
      canonical: `/${market}/${locale}`,
      languages: {
        "ar-EG": `/${market}/ar`,
        "en-EG": `/${market}/en`,
      },
    },
    openGraph: { locale: isAr ? "ar_EG" : "en_EG" },
  };
}

export default async function MarketLocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ market: string; locale: string }>;
}) {
  const { market, locale } = await params;
  if (!MARKETS.has(market) || !LOCALES.has(locale)) notFound();
  const marketCfg = getMarket(market);
  const loc = getLocale(locale);
  await refreshTablesFromPostgres(["settings"]).catch(() => undefined);
  const announcement = cleanPublicAnnouncement(getSetting<string>(loc === "ar" ? "announcement_ar" : "announcement_en", ""));
  const rate = await getFreshRateSnapshot();

  return (
    <StoreProvider locale={loc}>
      <SiteShell
        marketCode={marketCfg.code}
        locale={loc}
        announcement={announcement || undefined}
        rate={{
          sell_24_minor: rate.sell_24_minor,
          sell_21_minor: rate.sell_21_minor,
          sell_18_minor: rate.sell_18_minor,
          pound_sell_minor: rate.pound_sell_minor,
          status: rate.status,
          recorded_at: rate.recorded_at,
        }}
      >
        {children}
      </SiteShell>
    </StoreProvider>
  );
}
