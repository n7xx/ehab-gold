import { NextResponse } from "next/server";
import { postgresHealth } from "@/lib/postgres";
import { flushToPostgres, postgresSyncLoaded } from "@/lib/pg-sync";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await flushToPostgres().catch(() => false);
    const health = await postgresHealth();
    const counts = {
      products: (getDb().prepare("SELECT COUNT(*) AS n FROM products").get() as { n: number }).n,
      users: (getDb().prepare("SELECT COUNT(*) AS n FROM users").get() as { n: number }).n,
      orders: (getDb().prepare("SELECT COUNT(*) AS n FROM orders").get() as { n: number }).n,
    };
    return NextResponse.json(
      { ok: health.connected && health.probe, provider: "neon-postgres", runtimeSourceOfTruth: health.configured ? "neon-postgresql" : "sqlite-local", syncLoaded: postgresSyncLoaded(), syncError: (globalThis as Record<string, unknown>).__ehabPgSyncError ?? null, counts, ...health },
      { status: health.connected ? 200 : 503, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { ok: false, provider: "neon-postgres", configured: true, connected: false },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
