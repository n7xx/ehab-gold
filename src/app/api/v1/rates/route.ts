import { NextRequest, NextResponse } from "next/server";
import { getGoldPriceSourceMeta, getRateHistory, getSetting } from "@/lib/store-service";
import { getFreshRateSnapshot } from "@/services/gold/price-refresh";
import {
  GOLD_MARKET_HOURS_AR,
  GOLD_MARKET_HOURS_EN,
  rateFreshness,
  rateNumbersDisplayable,
  rateProvidesOunce,
} from "@/lib/gold-rate";
import { durableRead } from "@/lib/pg-sync";

export const dynamic = "force-dynamic";

async function GET_handler(req: NextRequest) {
  try {
    const market = req.nextUrl.searchParams.get("market");
    if (market && market !== "eg") {
      return NextResponse.json({ code: "NOT_FOUND", message: "Egypt market only" }, { status: 404 });
    }
    const rate = await getFreshRateSnapshot();
    const includeHistory = req.nextUrl.searchParams.get("history") === "1";
    const paused = getSetting<boolean>("rates_paused", false);
    const source = getGoldPriceSourceMeta();
    const showNumbers = rateNumbersDisplayable(rate);
    const active = showNumbers
      ? { ...rate, ounce_usd_cents: rateProvidesOunce(rate.source_name) ? rate.ounce_usd_cents : null }
      : {
          ...rate,
          sell_24_minor: null, buy_24_minor: null,
          sell_21_minor: null, buy_21_minor: null,
          sell_18_minor: null, buy_18_minor: null,
          sell_14_minor: null, buy_14_minor: null,
          pound_sell_minor: null, pound_buy_minor: null,
          ounce_usd_cents: null,
        };
    return NextResponse.json(
      {
        active,
        freshness: rateFreshness(rate),
        currency: "EGP",
        paused,
        source,
        checkedAt: source?.checkedAt ?? rate.recorded_at,
        priceChangedAt: source?.priceChangedAt ?? null,
        marketHours: { ar: GOLD_MARKET_HOURS_AR, en: GOLD_MARKET_HOURS_EN, timezone: "Africa/Cairo" },
        serverTimeUtc: new Date().toISOString(),
        ...(includeHistory
          ? {
              history: getRateHistory(40).map((h) => ({
                ...h,
                ounce_usd_cents: rateProvidesOunce(h.source_name) ? h.ounce_usd_cents : null,
              })),
            }
          : {}),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json({ code: "INTERNAL_ERROR", message: err instanceof Error ? err.message : "Error" }, { status: 500 });
  }
}

export async function GET(...args: Parameters<typeof GET_handler>) {
  return durableRead(() => GET_handler(...args));
}
