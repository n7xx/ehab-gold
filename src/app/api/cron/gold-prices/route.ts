import { NextRequest, NextResponse } from "next/server";
import { refreshGoldPrices } from "@/services/gold/price-refresh";

export const dynamic = "force-dynamic";

/**
 * Scheduled gold price refresh. Vercel Cron sends
 * Authorization: Bearer <CRON_SECRET>. Configure CRON_SECRET in the
 * deployment environment; without it this endpoint stays closed.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ code: "CRON_NOT_CONFIGURED" }, { status: 503 });
  }
  if (req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ code: "UNAUTHORIZED" }, { status: 401 });
  }
  const result = await refreshGoldPrices(true);
  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
}
