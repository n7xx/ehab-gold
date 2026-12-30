import { NextResponse } from "next/server";
import { ensurePostgresLoaded } from "@/lib/pg-sync";
import { postgresHealth } from "@/lib/postgres";
import { postgresSyncLoaded } from "@/lib/pg-sync";
import { getDb } from "@/lib/db";
import { durableRead } from "@/lib/pg-sync";

export const dynamic = "force-dynamic";

async function GET_handler() {
  await ensurePostgresLoaded().catch(() => undefined);
  try {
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

export async function GET(...args: Parameters<typeof GET_handler>) {
  return durableRead(() => GET_handler(...args));
}
