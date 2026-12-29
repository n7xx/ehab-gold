import React from "react";
import { StoreProvider } from "@/components/StoreProvider";
import { SiteShell } from "@/components/SiteShell";
import { getActiveRateSnapshot } from "@/lib/store-service";
import { getLocale, getMarket } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function MarketLocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ market: string; locale: string }>;
}) {
  const { market, locale } = await params;
  const marketCfg = getMarket(market);
  const loc = getLocale(locale);
  const rate = getActiveRateSnapshot();

  return (
    <StoreProvider locale={loc}>
      <SiteShell
        marketCode={marketCfg.code}
        locale={loc}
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
