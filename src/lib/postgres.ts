import { Pool } from "pg";
import { POSTGRES_SCHEMA_SQL, POSTGRES_SCHEMA_002_SQL } from "./postgres-schema";

const MIGRATIONS: Array<{ id: string; sql: string }> = [
  { id: "001_init", sql: POSTGRES_SCHEMA_SQL },
  { id: "002_email_password_reset", sql: POSTGRES_SCHEMA_002_SQL },
];

let pool: Pool | null = null;
let migrated: Promise<void> | null = null;

export function postgresConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

function getPool(): Pool {
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 3,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      statement_timeout: 15_000,
      query_timeout: 20_000,
      ssl: { rejectUnauthorized: false },
    });
  }
  return pool;
}

export async function ensurePostgresMigrated(): Promise<void> {
  if (!postgresConfigured()) throw new Error("DATABASE_URL not configured");
  if (!migrated) {
    migrated = (async () => {
      const client = await getPool().connect();
      try {
        // Fast path without the advisory lock: a frozen instance can hold
        // the session lock idle and block every cold start behind it.
        const applied = await client
          .query("SELECT id FROM schema_migrations")
          .then((r) => new Set(r.rows.map((row: { id: string }) => row.id)))
          .catch(() => new Set<string>());
        if (MIGRATIONS.every((m) => applied.has(m.id))) return;
        await client.query("SET lock_timeout = '10s'");
        await client.query("SELECT pg_advisory_lock(7282026)");
        await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
          id TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
        for (const migration of MIGRATIONS) {
          const done = await client.query(
            "SELECT 1 FROM schema_migrations WHERE id = $1",
            [migration.id],
          );
          if (done.rowCount === 0) {
            await client.query("BEGIN");
            try {
              await client.query(migration.sql);
              await client.query("INSERT INTO schema_migrations (id) VALUES ($1)", [
                migration.id,
              ]);
              await client.query("COMMIT");
            } catch (error) {
              await client.query("ROLLBACK");
              throw error;
            }
          }
        }
      } finally {
        await client.query("SELECT pg_advisory_unlock(7282026)").catch(() => undefined);
        client.release();
      }
    })().catch((error) => {
      migrated = null;
      throw error;
    });
  }
  return migrated;
}

export async function postgresHealth(): Promise<{
  configured: boolean; connected: boolean; migrated: boolean;
  tables: number; probe: boolean; latencyMs: number;
}> {
  const started = Date.now();
  if (!postgresConfigured()) {
    return { configured: false, connected: false, migrated: false, tables: 0, probe: false, latencyMs: 0 };
  }
  await ensurePostgresMigrated();
  const client = await getPool().connect();
  try {
    await client.query("SELECT 1");
    const tables = await client.query(
      "SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public'",
    );
    await client.query(`CREATE TABLE IF NOT EXISTS _health_probe (
      id TEXT PRIMARY KEY, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    const probeId = `probe_${Date.now()}`;
    await client.query("INSERT INTO _health_probe (id) VALUES ($1)", [probeId]);
    const read = await client.query("SELECT id FROM _health_probe WHERE id = $1", [probeId]);
    await client.query("DELETE FROM _health_probe WHERE id = $1", [probeId]);
    return {
      configured: true, connected: true, migrated: true,
      tables: tables.rows[0].n, probe: read.rowCount === 1,
      latencyMs: Date.now() - started,
    };
  } finally {
    client.release();
  }
}
