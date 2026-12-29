import { NextRequest, NextResponse } from "next/server";
import { getActiveRateSnapshot, getRateHistory, getSetting } from "@/lib/store-service";

export async function GET(req: NextRequest) {
  try {
    const includeHistory = req.nextUrl.searchParams.get("history") === "1";
    const rate = getActiveRateSnapshot();
    const paused = getSetting<boolean>("rates_paused", false);
    return NextResponse.json({
      active: rate,
      paused,
      serverTimeUtc: new Date().toISOString(),
      ...(includeHistory ? { history: getRateHistory(40) } : {}),
    });
  } catch (err) {
    return NextResponse.json({ code: "INTERNAL_ERROR", message: err instanceof Error ? err.message : "Error" }, { status: 500 });
  }
}
