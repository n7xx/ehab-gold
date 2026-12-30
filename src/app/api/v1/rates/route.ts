import { NextRequest, NextResponse } from "next/server";
import { getActiveRateSnapshot, getRateHistory, getSetting } from "@/lib/store-service";
import { refreshGoldPrices } from "@/services/gold/price-refresh";
import { durableRead } from "@/lib/pg-sync";

export const dynamic = "force-dynamic";

async function GET_handler(req: NextRequest) {
  try {
    let rate = getActiveRateSnapshot();
    // Self-healing refresh: if the stored rate is demo or stale, pull the
    // live Egyptian market price (deduplicated, at most once a minute).
    if (rate.status === "stale" || rate.status === "demo") {
      const refreshed = await refreshGoldPrices();
      if (refreshed.updated) rate = getActiveRateSnapshot();
    }
    const includeHistory = req.nextUrl.searchParams.get("history") === "1";
    const paused = getSetting<boolean>("rates_paused", false);
    const source = getSetting<Record<string, unknown> | null>("gold_price_source", null);
    return NextResponse.json(
      {
        active: rate,
        paused,
        source,
        serverTimeUtc: new Date().toISOString(),
        ...(includeHistory ? { history: getRateHistory(40) } : {}),
      },
      { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } }
    );
  } catch (err) {
    return NextResponse.json({ code: "INTERNAL_ERROR", message: err instanceof Error ? err.message : "Error" }, { status: 500 });
  }
}

export async function GET(...args: Parameters<typeof GET_handler>) {
  return durableRead(() => GET_handler(...args));
}
