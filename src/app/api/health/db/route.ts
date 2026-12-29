import { NextResponse } from "next/server";
import { postgresHealth } from "@/lib/postgres";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const health = await postgresHealth();
    return NextResponse.json(
      { ok: health.connected && health.probe, provider: "neon-postgres", ...health },
      { status: health.connected ? 200 : 503, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { ok: false, provider: "neon-postgres", configured: true, connected: false },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
