import { NextRequest, NextResponse } from "next/server";
import { refreshGoldPrices } from "@/services/gold/price-refresh";
import { durableRead } from "@/lib/pg-sync";

export const dynamic = "force-dynamic";

/**
 * Scheduled gold price refresh. Vercel Cron sends
 * Authorization: Bearer <CRON_SECRET>. Configure CRON_SECRET in the
 * deployment environment; without it this endpoint stays closed.
 */
async function GET_handler(req: NextRequest) {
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

export async function GET(...args: Parameters<typeof GET_handler>) {
  return durableRead(() => GET_handler(...args));
}
