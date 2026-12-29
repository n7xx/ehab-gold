/**
 * Neon PostgreSQL persistence sync.
 *
 * The application service layer is synchronous (node:sqlite). In deployed
 * environments with DATABASE_URL set, Neon is the source of truth:
 *  - on server start (instrumentation register) the full dataset is loaded
 *    from Neon into the local working copy before requests are served;
 *  - every write is flushed back to Neon (debounced full-table replace in
 *    one transaction under an advisory lock), so records survive redeploys
 *    and cold starts;
 *  - if DATABASE_URL is set and Neon cannot be reached at startup, startup
 *    fails loudly instead of silently falling back to ephemeral SQLite.
 * Without DATABASE_URL (isolated local development) SQLite runs standalone.
 */
import { Pool } from "pg";
import { getDb } from "./db";
import { ensurePostgresMigrated, postgresConfigured } from "./postgres";

let pool: Pool | null = null;
let lastChanges = -1;
let flushing: Promise<void> | null = null;
let loaded = false;

function getPool(): Pool {
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 3,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl: { rejectUnauthorized: false },
    });
  }
  return pool;
}

type ColMeta = { table: string; column: string; type: string };

async function pgColumns(client: import("pg").PoolClient): Promise<Map<string, ColMeta[]>> {
  const res = await client.query(
    `SELECT table_name, column_name, data_type FROM information_schema.columns
     WHERE table_schema='public' ORDER BY table_name, ordinal_position`,
  );
  const map = new Map<string, ColMeta[]>();
  for (const r of res.rows) {
    const list = map.get(r.table_name) ?? [];
    list.push({ table: r.table_name, column: r.column_name, type: r.data_type });
    map.set(r.table_name, list);
  }
  return map;
}

function sqliteTables(): string[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
    .all() as { name: string }[];
  return rows.map((r) => r.name);
}

function toPg(value: unknown, type: string): unknown {
  if (value === null || value === undefined) return null;
  if (type === "boolean") return value === 1 || value === true || value === "1";
  if (type === "jsonb" || type === "json") {
    return typeof value === "string" ? value : JSON.stringify(value);
  }
  return value;
}

function fromPg(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") return JSON.stringify(value);
  return value;
}

/** Load the full dataset from Neon into the local working copy. */
export async function loadFromPostgres(): Promise<{ tables: number; rows: number; seeded: boolean }> {
  if (!postgresConfigured()) return { tables: 0, rows: 0, seeded: false };
  await ensurePostgresMigrated();
  const db = getDb(); // ensures schema + demo seed when empty
  const client = await getPool().connect();
  try {
    const cols = await pgColumns(client);
    const tables = sqliteTables().filter((t) => cols.has(t));
    const countRes = await client.query("SELECT count(*)::int AS n FROM products").catch(() => ({ rows: [{ n: 0 }] }));
    if ((countRes.rows[0]?.n ?? 0) === 0) {
      // First boot against an empty Neon: push the seeded dataset up.
      await flushToPostgres(true);
      loaded = true;
      return { tables: tables.length, rows: 0, seeded: true };
    }
    let total = 0;
    db.exec("PRAGMA foreign_keys = OFF;");
    try {
      db.exec("BEGIN;");
      for (const table of tables) {
        const meta = cols.get(table)!;
        const colInfo = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string; type: string; notnull: number; dflt_value: string | null }[];
        const sqliteCols = colInfo.map((c) => c.name);
        const shared = meta.map((m) => m.column).filter((c) => sqliteCols.includes(c));
        if (!shared.length) continue;
        const missing = colInfo.filter((c) => !shared.includes(c.name) && c.notnull && c.dflt_value === null);
        const insertCols = [...shared, ...missing.map((c) => c.name)];
        const res = await client.query(`SELECT ${shared.map((c) => `"${c}"`).join(",")} FROM "${table}"`);
        db.prepare(`DELETE FROM ${table}`).run();
        if (!res.rows.length) continue;
        const stmt = db.prepare(
          `INSERT OR REPLACE INTO ${table} (${insertCols.join(",")}) VALUES (${insertCols.map(() => "?").join(",")})`,
        );
        for (const row of res.rows) {
          const values = shared.map((c) => {
            const v = fromPg(row[c]);
            return (v === null && c.endsWith("_at") ? new Date().toISOString() : v) as never;
          });
          for (const c of missing) {
            values.push((c.name.endsWith("_at") ? new Date().toISOString()
              : c.name.endsWith("_json") ? "[]"
              : /INT|REAL|NUM/.test(c.type) ? 0 : "") as never);
          }
          stmt.run(...values);
          total++;
        }
      }
      db.exec("COMMIT;");
    } catch (err) {
      try { db.exec("ROLLBACK;"); } catch { /* ignore */ }
      throw err;
    } finally {
      db.exec("PRAGMA foreign_keys = ON;");
    }
    loaded = true;
    lastChanges = currentChanges();
    return { tables: tables.length, rows: total, seeded: false };
  } finally {
    client.release();
  }
}

function currentChanges(): number {
  try {
    const row = getDb().prepare("SELECT total_changes() AS n").get() as { n: number };
    return row.n;
  } catch {
    return -1;
  }
}

/** Flush the full working dataset to Neon in one transaction. */
export async function flushToPostgres(force = false): Promise<boolean> {
  if (!postgresConfigured()) return false;
  if (flushing) return flushing.then(() => true);
  const changes = currentChanges();
  if (!force && changes === lastChanges) return false;
  flushing = (async () => {
    await ensurePostgresMigrated();
    const db = getDb();
    const client = await getPool().connect();
    try {
      const cols = await pgColumns(client);
      let tables = sqliteTables().filter((t) => cols.has(t));
      if (!force) {
        try {
          const dirty = (db.prepare("SELECT name FROM _dirty_tables").all() as { name: string }[]).map((r) => r.name);
          tables = tables.filter((t) => dirty.includes(t));
          db.exec("DELETE FROM _dirty_tables");
        } catch { /* full flush fallback */ }
      }
      if (!tables.length) { lastChanges = currentChanges(); return; }
      await client.query("SELECT pg_advisory_lock(7282027)");
      try {
        await client.query("BEGIN");
        for (const table of [...tables].reverse()) {
          await client.query(`DELETE FROM "${table}"`).catch(() => undefined);
        }
        for (const table of tables) {
          const meta = cols.get(table)!;
          const sqliteCols = (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
          const shared = meta.filter((m) => sqliteCols.includes(m.column));
          if (!shared.length) continue;
          const rows = db.prepare(`SELECT ${shared.map((m) => m.column).join(",")} FROM ${table}`).all() as Record<string, unknown>[];
          const names = shared.map((m) => `"${m.column}"`).join(",");
          const chunkSize = Math.max(1, Math.floor(60000 / shared.length));
          for (let i = 0; i < rows.length; i += chunkSize) {
            const chunk = rows.slice(i, i + chunkSize);
            const values: unknown[] = [];
            const tuples = chunk.map((row, r) => {
              const ph = shared.map((m, c) => {
                values.push(toPg(row[m.column], m.type));
                return `$${r * shared.length + c + 1}`;
              });
              return `(${ph.join(",")})`;
            });
            await client.query(
              `INSERT INTO "${table}" (${names}) VALUES ${tuples.join(",")} ON CONFLICT DO NOTHING`,
              values,
            );
          }
        }
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw err;
      } finally {
        await client.query("SELECT pg_advisory_unlock(7282027)").catch(() => undefined);
      }
      lastChanges = currentChanges();
    } finally {
      client.release();
    }
  })().finally(() => { flushing = null; });
  await flushing;
  return true;
}

export function postgresSyncLoaded(): boolean {
  return loaded;
}

/** Start the debounced write-through flusher (deployed environments). */
function installDirtyTriggers(): void {
  const db = getDb();
  db.exec("CREATE TEMP TABLE IF NOT EXISTS _dirty_tables (name TEXT PRIMARY KEY)");
  for (const table of sqliteTables()) {
    for (const op of ["INSERT", "UPDATE", "DELETE"]) {
      db.exec(
        `CREATE TEMP TRIGGER IF NOT EXISTS _dirty_${table}_${op.toLowerCase()}
         AFTER ${op} ON ${table}
         BEGIN INSERT OR IGNORE INTO _dirty_tables (name) VALUES ('${table}'); END`,
      );
    }
  }
}

export function startPostgresSync(): void {
  if (!postgresConfigured()) return;
  try { installDirtyTriggers(); } catch (err) { console.error("dirty triggers failed", err); }
  const timer = setInterval(() => {
    flushToPostgres().catch((err) => console.error("postgres flush failed", err));
  }, 8000);
  timer.unref?.();
}
