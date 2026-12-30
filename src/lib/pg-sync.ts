/**
 * Neon PostgreSQL persistence sync.
 *
 * The application service layer is synchronous (node:sqlite). In deployed
 * environments with DATABASE_URL set, Neon is the source of truth:
 *  - each serverless instance loads the dataset from Neon into its local
 *    working copy before serving;
 *  - payment-critical boundaries refresh their tables from Neon first, so a
 *    warm instance can never act on a stale copy (an order created on a
 *    Preview instance must be visible to the Production webhook instance,
 *    and a capture flushed by the webhook must be visible to the status
 *    poller on the Preview instance);
 *  - writes flush back row-by-row (only rows this instance actually changed,
 *    tracked by triggers) and commit before a success response, so one
 *    instance can never delete or overwrite another instance's newer rows;
 *  - durable boundaries are serialized inside an instance so a refresh can
 *    never replace tables underneath an in-flight mutation.
 * Without DATABASE_URL (isolated local development) SQLite runs standalone.
 */
import { Pool } from "pg";
import { getDb } from "./db";
import { ensurePostgresMigrated, postgresConfigured } from "./postgres";

let pool: Pool | null = null;
let flushing: Promise<void> | null = null;
const syncState = globalThis as Record<string, unknown>;
function setLoaded(v: boolean) { syncState.__ehabPgSyncLoaded = v; }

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

function pkColumns(table: string): string[] {
  const info = getDb().prepare(`PRAGMA table_info(${table})`).all() as { name: string; pk: number }[];
  return info.filter((c) => c.pk > 0).sort((a, b) => a.pk - b.pk).map((c) => c.name);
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

/** Row-level change tracking: triggers record exactly which rows changed. */
function installDirtyTriggers(): void {
  const db = getDb();
  db.exec(`CREATE TEMP TABLE IF NOT EXISTS _dirty_rows (
    table_name TEXT NOT NULL, pk_json TEXT NOT NULL,
    PRIMARY KEY (table_name, pk_json))`);
  db.exec(`CREATE TEMP TABLE IF NOT EXISTS _deleted_rows (
    table_name TEXT NOT NULL, pk_json TEXT NOT NULL,
    PRIMARY KEY (table_name, pk_json))`);
  for (const table of sqliteTables()) {
    const pks = pkColumns(table);
    if (!pks.length) continue;
    const newPk = `json_object(${pks.map((c) => `'${c}', NEW.${c}`).join(", ")})`;
    const oldPk = `json_object(${pks.map((c) => `'${c}', OLD.${c}`).join(", ")})`;
    db.exec(
      `CREATE TEMP TRIGGER IF NOT EXISTS _dirty_${table}_insert AFTER INSERT ON ${table}
       BEGIN
         INSERT OR IGNORE INTO _dirty_rows VALUES ('${table}', ${newPk});
         DELETE FROM _deleted_rows WHERE table_name='${table}' AND pk_json=${newPk};
       END`,
    );
    db.exec(
      `CREATE TEMP TRIGGER IF NOT EXISTS _dirty_${table}_update AFTER UPDATE ON ${table}
       BEGIN
         INSERT OR IGNORE INTO _dirty_rows VALUES ('${table}', ${newPk});
         DELETE FROM _deleted_rows WHERE table_name='${table}' AND pk_json=${newPk};
       END`,
    );
    db.exec(
      `CREATE TEMP TRIGGER IF NOT EXISTS _dirty_${table}_delete AFTER DELETE ON ${table}
       BEGIN
         INSERT OR IGNORE INTO _deleted_rows VALUES ('${table}', ${oldPk});
         DELETE FROM _dirty_rows WHERE table_name='${table}' AND pk_json=${oldPk};
       END`,
    );
  }
}

function clearTrackedChanges(tables?: string[]): void {
  const db = getDb();
  try {
    if (!tables) {
      db.exec("DELETE FROM _dirty_rows; DELETE FROM _deleted_rows;");
    } else if (tables.length) {
      const ph = tables.map(() => "?").join(",");
      db.prepare(`DELETE FROM _dirty_rows WHERE table_name IN (${ph})`).run(...tables);
      db.prepare(`DELETE FROM _deleted_rows WHERE table_name IN (${ph})`).run(...tables);
    }
  } catch { /* tracking tables not installed yet */ }
}

async function loadTables(
  client: import("pg").PoolClient,
  cols: Map<string, ColMeta[]>,
  tables: string[],
): Promise<number> {
  const db = getDb();
  let total = 0;
  db.exec("PRAGMA foreign_keys = OFF;");
  try {
    db.exec("BEGIN;");
    for (const table of tables) {
      const meta = cols.get(table);
      if (!meta) continue;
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
  // Loading is not a local change: never flush the just-loaded copy back
  // over Neon (that would erase rows other instances wrote meanwhile).
  clearTrackedChanges(tables);
  return total;
}

/** Load the full dataset from Neon into the local working copy. */
export async function loadFromPostgres(): Promise<{ tables: number; rows: number; seeded: boolean }> {
  if (!postgresConfigured()) return { tables: 0, rows: 0, seeded: false };
  await ensurePostgresMigrated();
  getDb(); // ensures schema + demo seed when empty
  const client = await getPool().connect();
  try {
    const cols = await pgColumns(client);
    const tables = sqliteTables().filter((t) => cols.has(t));
    const countRes = await client.query("SELECT count(*)::int AS n FROM products").catch(() => ({ rows: [{ n: 0 }] }));
    if ((countRes.rows[0]?.n ?? 0) === 0) {
      await flushToPostgres(true);
      setLoaded(true);
      return { tables: tables.length, rows: 0, seeded: true };
    }
    const total = await loadTables(client, cols, tables);
    setLoaded(true);
    return { tables: tables.length, rows: total, seeded: false };
  } finally {
    client.release();
  }
}

/**
 * Reload specific tables from Neon. Payment boundaries call this so a warm
 * instance never decides from a stale copy of orders/payments.
 */
export async function refreshTablesFromPostgres(tables: string[]): Promise<void> {
  if (!postgresConfigured()) return;
  await ensurePostgresLoaded();
  try { installDirtyTriggers(); } catch { /* already installed */ }
  const client = await getPool().connect();
  try {
    const cols = await pgColumns(client);
    const wanted = tables.filter((t) => cols.has(t) && sqliteTables().includes(t));
    if (wanted.length) await loadTables(client, cols, wanted);
  } finally {
    client.release();
  }
}

interface TrackedRow { table_name: string; pk_json: string }

function trackedRows(kind: "_dirty_rows" | "_deleted_rows"): TrackedRow[] {
  try {
    return getDb().prepare(`SELECT table_name, pk_json FROM ${kind}`).all() as unknown as TrackedRow[];
  } catch {
    return [];
  }
}

/**
 * Flush only the rows this instance changed (upsert) and deleted, in one
 * transaction under an advisory lock. Concurrent rows from other instances
 * in the same tables are left untouched.
 */
export async function flushToPostgres(force = false): Promise<boolean> {
  if (!postgresConfigured()) return false;
  if (flushing) return flushing.then(() => true);
  try { installDirtyTriggers(); } catch { /* already installed */ }
  const dirty = force ? [] : trackedRows("_dirty_rows");
  const deleted = force ? [] : trackedRows("_deleted_rows");
  if (!force && dirty.length === 0 && deleted.length === 0) return false;
  flushing = (async () => {
    await ensurePostgresMigrated();
    const db = getDb();
    const client = await getPool().connect();
    try {
      const cols = await pgColumns(client);
      const allTables = sqliteTables().filter((t) => cols.has(t));
      const tables = force
        ? allTables
        : [...new Set([...dirty, ...deleted].map((r) => r.table_name))].filter((t) => allTables.includes(t));
      if (!tables.length) { clearTrackedChanges(); return; }
      await client.query("SELECT pg_advisory_lock(7282027)");
      try {
        await client.query("BEGIN");
        for (const table of tables) {
          const meta = cols.get(table)!;
          const sqliteCols = (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
          const shared = meta.filter((m) => sqliteCols.includes(m.column));
          if (!shared.length) continue;
          const pks = pkColumns(table).filter((c) => shared.some((m) => m.column === c));
          let rows: Record<string, unknown>[];
          if (force || pks.length === 0) {
            rows = db.prepare(`SELECT ${shared.map((m) => m.column).join(",")} FROM ${table}`).all() as Record<string, unknown>[];
          } else {
            rows = [];
            const where = pks.map((c) => `${c} = ?`).join(" AND ");
            const stmt = db.prepare(`SELECT ${shared.map((m) => m.column).join(",")} FROM ${table} WHERE ${where}`);
            for (const entry of dirty.filter((r) => r.table_name === table)) {
              const pk = JSON.parse(entry.pk_json) as Record<string, unknown>;
              const row = stmt.get(...pks.map((c) => pk[c] as never)) as Record<string, unknown> | undefined;
              if (row) rows.push(row);
            }
          }
          const names = shared.map((m) => `"${m.column}"`).join(",");
          const nonPk = shared.filter((m) => !pks.includes(m.column));
          const conflict = pks.length && nonPk.length
            ? `ON CONFLICT (${pks.map((c) => `"${c}"`).join(",")}) DO UPDATE SET ${nonPk.map((m) => `"${m.column}" = EXCLUDED."${m.column}"`).join(",")}`
            : "ON CONFLICT DO NOTHING";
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
              `INSERT INTO "${table}" (${names}) VALUES ${tuples.join(",")} ${conflict}`,
              values,
            );
          }
          if (!force && pks.length) {
            for (const entry of deleted.filter((r) => r.table_name === table)) {
              const pk = JSON.parse(entry.pk_json) as Record<string, unknown>;
              await client.query(
                `DELETE FROM "${table}" WHERE ${pks.map((c, i) => `"${c}" = $${i + 1}`).join(" AND ")}`,
                pks.map((c) => pk[c]),
              );
            }
          }
        }
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw err;
      } finally {
        await client.query("SELECT pg_advisory_unlock(7282027)").catch(() => undefined);
      }
      clearTrackedChanges();
    } finally {
      client.release();
    }
  })().finally(() => { flushing = null; });
  await flushing;
  return true;
}

export function postgresSyncLoaded(): boolean {
  return syncState.__ehabPgSyncLoaded === true;
}

export function startPostgresSync(): void {
  if (!postgresConfigured()) return;
  try { installDirtyTriggers(); } catch (err) { console.error("dirty triggers failed", err); }
  // No timer-based persistence: critical mutations flush synchronously
  // via durableMutation before a success response is returned.
}

/** Load once per process (serverless-safe; instrumentation alone is not
 * guaranteed to run in the same lambda that serves an API route). */
export async function ensurePostgresLoaded(): Promise<void> {
  if (!postgresConfigured() || postgresSyncLoaded()) return;
  const g = globalThis as Record<string, unknown>;
  if (!g.__ehabPgLoadPromise) {
    g.__ehabPgLoadPromise = loadFromPostgres()
      .then(() => { try { installDirtyTriggers(); } catch { /* already */ } })
      .catch((err) => {
        g.__ehabPgSyncError = err instanceof Error ? err.message : String(err);
        g.__ehabPgLoadPromise = null;
        throw err;
      });
  }
  await (g.__ehabPgLoadPromise as Promise<void>);
}

/** Flush now (call via after() in mutation routes; setInterval is frozen
 * between serverless invocations and cannot be relied on). */
export async function flushPostgresNow(): Promise<void> {
  try { installDirtyTriggers(); } catch { /* already installed */ }
  await flushToPostgres();
}

/** Serialize durable boundaries inside one instance. */
let boundaryChain: Promise<unknown> = Promise.resolve();
function serialized<T>(fn: () => Promise<T>): Promise<T> {
  const run = boundaryChain.then(fn, fn);
  boundaryChain = run.then(() => undefined, () => undefined);
  return run;
}

/** Tables the storefront catalog/search/product pages read. */
export const CATALOG_REFRESH_TABLES = [
  "products",
  "variants",
  "inventory_units",
  "categories",
  "branches",
  "rate_snapshots",
  "settings",
  "holds",
];

/**
 * Refresh catalog tables from Neon before a storefront server render, so a
 * product an admin just created on another instance appears in shop/search
 * immediately instead of waiting for a redeploy. Serialized with durable
 * boundaries so it never replaces tables under an in-flight mutation.
 */
export async function refreshCatalogTables(): Promise<void> {
  if (!postgresConfigured()) return;
  await serialized(async () => {
    try {
      await refreshTablesFromPostgres(CATALOG_REFRESH_TABLES);
    } catch (err) {
      console.error("catalog refresh failed", err);
    }
  });
}

export interface DurableOptions {
  /** Tables to reload from Neon before serving (stale-copy guard). */
  refreshTables?: string[];
}

/** Tables a Paymob capture touches; refreshed before webhook/reconcile. */
export const PAYMENT_REFRESH_TABLES = [
  "orders",
  "order_lines",
  "payment_attempts",
  "payment_events",
  "inventory_units",
  "products",
  "outbox_events",
];

/**
 * Durable mutation boundary. In deployed environments every critical
 * write is committed to PostgreSQL before the success response returns.
 * Persistence failure becomes a 503, never a false success.
 */
export async function durableMutation<T extends Response>(
  fn: () => Promise<T> | T,
  opts: DurableOptions = {},
): Promise<Response> {
  if (!postgresConfigured()) return fn();
  return serialized(async () => {
    try {
      await ensurePostgresLoaded();
      try { installDirtyTriggers(); } catch { /* already installed */ }
      if (opts.refreshTables?.length) await refreshTablesFromPostgres(opts.refreshTables);
      const res = await fn();
      if (res.status < 400) {
        let lastErr: unknown;
        for (let attempt = 0; attempt < 3; attempt++) {
          try { await flushToPostgres(); lastErr = undefined; break; }
          catch (err) { lastErr = err; await new Promise((r) => setTimeout(r, 400 * (attempt + 1))); }
        }
        if (lastErr) throw lastErr;
      } else if (opts.refreshTables?.length) {
        // A rejected request must not leave unflushed local changes behind
        // for a later flush to publish; reload the refreshed tables.
        await refreshTablesFromPostgres(opts.refreshTables).catch(() => undefined);
      }
      return res;
    } catch (err) {
      console.error("durable mutation failed", err);
      return Response.json(
        { error: { code: "PERSISTENCE_UNAVAILABLE", message: "تعذر حفظ البيانات بأمان، حاول مرة أخرى" } },
        { status: 503 },
      );
    }
  });
}

/** Read boundary: ensure this instance has loaded Neon before serving. */
export async function durableRead<T extends Response>(
  fn: () => Promise<T> | T,
  opts: DurableOptions = {},
): Promise<Response> {
  if (!postgresConfigured()) return fn();
  return serialized(async () => {
    try {
      await ensurePostgresLoaded();
      if (opts.refreshTables?.length) await refreshTablesFromPostgres(opts.refreshTables);
    } catch (err) {
      console.error("postgres load failed", err);
      return Response.json(
        { error: { code: "PERSISTENCE_UNAVAILABLE", message: "قاعدة البيانات غير متاحة مؤقتا" } },
        { status: 503 },
      );
    }
    return fn();
  });
}
