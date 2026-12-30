/**
 * Runtime SQLite database layer using Node 22 built-in `node:sqlite`.
 * Mirrors `db/schema.postgres.sql` 1:1 with ACID `BEGIN IMMEDIATE` transactions
 * to safely handle concurrent last-unit holds, slot bookings, and idempotent payments.
 */
import path from "node:path";
import fs from "node:fs";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";

const DB_DIR = path.join(process.cwd(), "data");
const DB_PATH = process.env.DATABASE_PATH || path.join(DB_DIR, "ehab-gold.sqlite");

const globalForDb = globalThis as unknown as {
  __ehabGoldDb?: DatabaseSync;
  __ehabGoldSchemaReady?: boolean;
};

export function getDb(): DatabaseSync {
  if (!globalForDb.__ehabGoldDb) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    const db = new DatabaseSync(DB_PATH);
    db.exec("PRAGMA journal_mode = WAL;");
    db.exec("PRAGMA busy_timeout = 5000;");
    db.exec("PRAGMA foreign_keys = ON;");
    globalForDb.__ehabGoldDb = db;
  }
  if (!globalForDb.__ehabGoldSchemaReady) {
    initSchema(globalForDb.__ehabGoldDb);
    globalForDb.__ehabGoldSchemaReady = true;
    // Fresh deployments (e.g. Vercel preview with ephemeral /tmp SQLite)
    // must not 500 on an empty catalog: seed demo data once when empty.
    // Production with a real database is unaffected because products exist,
    // and DEMO_MODE=false never creates demo accounts.
    try {
      const count = (globalForDb.__ehabGoldDb.prepare("SELECT COUNT(*) as c FROM products").get() as { c: number }).c;
      if (count === 0 && process.env.DEMO_MODE === "true") {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { runSeed } = require("./seed") as typeof import("./seed");
        runSeed();
      }
    } catch (err) {
      console.error("auto-seed failed", err);
    }
  }
  return globalForDb.__ehabGoldDb;
}

export function resetDbHandle() {
  if (globalForDb.__ehabGoldDb) {
    try {
      globalForDb.__ehabGoldDb.close();
    } catch {
      // ignore
    }
    globalForDb.__ehabGoldDb = undefined;
    globalForDb.__ehabGoldSchemaReady = false;
  }
}

export function toPlain<T>(row: unknown): T | null {
  if (!row || typeof row !== "object") return null;
  return { ...(row as Record<string, unknown>) } as T;
}

export function toPlainList<T>(rows: unknown[]): T[] {
  return rows.map((r) => ({ ...(r as Record<string, unknown>) }) as T);
}

/** Run an atomic immediate write transaction for race-condition protection */
export function withTx<T>(fn: (db: DatabaseSync) => T): T {
  const db = getDb();
  db.exec("BEGIN IMMEDIATE;");
  try {
    const result = fn(db);
    db.exec("COMMIT;");
    return result;
  } catch (err) {
    try {
      db.exec("ROLLBACK;");
    } catch {
      // ignore rollback error
    }
    throw err;
  }
}

export function newId(prefix = "id"): string {
  return `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function initSchema(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE,
      phone TEXT UNIQUE,
      full_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'customer',
      locale TEXT NOT NULL DEFAULT 'ar',
      marketing_consent INTEGER NOT NULL DEFAULT 0,
      mfa_enabled INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      user_agent TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS branches (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      market_code TEXT NOT NULL DEFAULT 'eg',
      name_ar TEXT NOT NULL,
      name_en TEXT NOT NULL,
      address_ar TEXT NOT NULL,
      address_en TEXT NOT NULL,
      phone TEXT,
      whatsapp TEXT,
      timezone TEXT NOT NULL DEFAULT 'Africa/Cairo',
      open_hour INTEGER NOT NULL DEFAULT 11,
      close_hour INTEGER NOT NULL DEFAULT 22,
      is_public INTEGER NOT NULL DEFAULT 1,
      is_sandbox INTEGER NOT NULL DEFAULT 0,
      slot_capacity INTEGER NOT NULL DEFAULT 3,
      maps_url TEXT,
      coordinates TEXT
    );

    CREATE TABLE IF NOT EXISTS branch_memberships (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
      PRIMARY KEY (user_id, branch_id)
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      group_type TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      name_en TEXT NOT NULL,
      description_ar TEXT,
      description_en TEXT,
      image_url TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      sku_prefix TEXT NOT NULL,
      category_slug TEXT NOT NULL REFERENCES categories(slug),
      name_ar TEXT NOT NULL,
      name_en TEXT NOT NULL,
      description_ar TEXT NOT NULL,
      description_en TEXT NOT NULL,
      karat INTEGER NOT NULL,
      color TEXT NOT NULL DEFAULT 'yellow',
      style_tags TEXT NOT NULL DEFAULT 'classic',
      occasion_tags TEXT NOT NULL DEFAULT '',
      is_standard_qty INTEGER NOT NULL DEFAULT 0,
      is_pair_bands INTEGER NOT NULL DEFAULT 0,
      is_indivisible_set INTEGER NOT NULL DEFAULT 0,
      is_made_to_order INTEGER NOT NULL DEFAULT 0,
      supplier_all_inclusive INTEGER NOT NULL DEFAULT 0,
      workmanship_type TEXT NOT NULL,
      workmanship_value INTEGER NOT NULL DEFAULT 0,
      stones_minor INTEGER NOT NULL DEFAULT 0,
      stones_desc_ar TEXT,
      stones_desc_en TEXT,
      dimensions_ar TEXT,
      dimensions_en TEXT,
      clasp_ar TEXT,
      clasp_en TEXT,
      package_contents_ar TEXT,
      package_contents_en TEXT,
      piece_count INTEGER NOT NULL DEFAULT 1,
      image_url TEXT NOT NULL,
      gallery_json TEXT NOT NULL DEFAULT '[]',
      search_tokens TEXT NOT NULL DEFAULT '',
      featured INTEGER NOT NULL DEFAULT 0,
      is_new INTEGER NOT NULL DEFAULT 0,
      is_bestseller INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS variants (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id),
      sku TEXT UNIQUE NOT NULL,
      label_ar TEXT NOT NULL,
      label_en TEXT NOT NULL,
      size_value REAL,
      length_cm REAL,
      color TEXT NOT NULL DEFAULT 'yellow',
      karat INTEGER NOT NULL,
      gross_micro_grams INTEGER NOT NULL,
      non_gold_micro_grams INTEGER NOT NULL DEFAULT 0,
      image_url TEXT
    );

    CREATE TABLE IF NOT EXISTS inventory_units (
      id TEXT PRIMARY KEY,
      unit_code TEXT UNIQUE NOT NULL,
      variant_id TEXT NOT NULL REFERENCES variants(id),
      product_id TEXT NOT NULL REFERENCES products(id),
      branch_id TEXT NOT NULL REFERENCES branches(id),
      gross_micro_grams INTEGER NOT NULL,
      non_gold_micro_grams INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'available',
      quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 0),
      certificate_code TEXT,
      hold_id TEXT,
      hold_version INTEGER NOT NULL DEFAULT 0,
      hold_expires_at TEXT,
      sold_order_id TEXT,
      weighed_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS unit_components (
      set_product_id TEXT NOT NULL REFERENCES products(id),
      component_unit_id TEXT NOT NULL REFERENCES inventory_units(id),
      PRIMARY KEY (set_product_id, component_unit_id)
    );

    CREATE TABLE IF NOT EXISTS rate_snapshots (
      id TEXT PRIMARY KEY,
      market_code TEXT NOT NULL DEFAULT 'eg',
      currency TEXT NOT NULL DEFAULT 'EGP',
      source_name TEXT NOT NULL,
      status TEXT NOT NULL,
      sell_24_minor INTEGER NOT NULL,
      buy_24_minor INTEGER NOT NULL,
      sell_21_minor INTEGER NOT NULL,
      buy_21_minor INTEGER NOT NULL,
      sell_18_minor INTEGER NOT NULL,
      buy_18_minor INTEGER NOT NULL,
      sell_14_minor INTEGER NOT NULL,
      buy_14_minor INTEGER NOT NULL,
      pound_sell_minor INTEGER NOT NULL,
      pound_buy_minor INTEGER NOT NULL,
      ounce_usd_cents INTEGER NOT NULL,
      sequence_num INTEGER NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 0,
      recorded_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rate_proposals (
      id TEXT PRIMARY KEY,
      proposed_by TEXT NOT NULL,
      approved_by TEXT,
      sell_21_minor INTEGER NOT NULL,
      buy_21_minor INTEGER NOT NULL,
      sell_24_minor INTEGER NOT NULL,
      buy_24_minor INTEGER NOT NULL,
      sell_18_minor INTEGER NOT NULL,
      buy_18_minor INTEGER NOT NULL,
      sell_14_minor INTEGER NOT NULL,
      buy_14_minor INTEGER NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      expires_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS promotions (
      code TEXT PRIMARY KEY,
      title_ar TEXT NOT NULL,
      title_en TEXT NOT NULL,
      scope TEXT NOT NULL,
      discount_type TEXT NOT NULL,
      value INTEGER NOT NULL,
      max_discount_minor INTEGER,
      active INTEGER NOT NULL DEFAULT 1,
      expires_at TEXT
    );

    CREATE TABLE IF NOT EXISTS carts (
      id TEXT PRIMARY KEY,
      owner_token TEXT NOT NULL UNIQUE,
      market_code TEXT NOT NULL DEFAULT 'eg',
      coupon_code TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cart_lines (
      id TEXT PRIMARY KEY,
      cart_id TEXT NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id),
      variant_id TEXT NOT NULL REFERENCES variants(id),
      unit_id TEXT,
      quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1),
      options_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS wishlists (
      id TEXT PRIMARY KEY,
      owner_token TEXT NOT NULL,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS wishlist_items (
      id TEXT PRIMARY KEY,
      wishlist_id TEXT NOT NULL REFERENCES wishlists(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id),
      variant_id TEXT,
      created_at TEXT NOT NULL,
      UNIQUE (wishlist_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS bridal_sets (
      id TEXT PRIMARY KEY,
      owner_token TEXT NOT NULL,
      user_id TEXT,
      title TEXT NOT NULL,
      budget_minor INTEGER NOT NULL,
      taste_tag TEXT,
      items_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS share_tokens (
      token TEXT PRIMARY KEY,
      resource_type TEXT NOT NULL,
      resource_id TEXT NOT NULL,
      owner_token TEXT NOT NULL,
      hide_prices INTEGER NOT NULL DEFAULT 1,
      allow_voting INTEGER NOT NULL DEFAULT 1,
      revoked INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS share_votes (
      id TEXT PRIMARY KEY,
      share_token TEXT NOT NULL REFERENCES share_tokens(token) ON DELETE CASCADE,
      item_id TEXT NOT NULL,
      voter_name TEXT NOT NULL,
      vote TEXT NOT NULL,
      note TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS quotes (
      id TEXT PRIMARY KEY,
      owner_token TEXT NOT NULL,
      market_code TEXT NOT NULL DEFAULT 'eg',
      currency TEXT NOT NULL DEFAULT 'EGP',
      rate_snapshot_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      payable_minor INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS holds (
      id TEXT PRIMARY KEY,
      owner_token TEXT NOT NULL,
      quote_id TEXT,
      booking_id TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'active',
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      booking_number TEXT UNIQUE NOT NULL,
      access_token TEXT NOT NULL,
      owner_token TEXT NOT NULL,
      user_id TEXT,
      branch_id TEXT NOT NULL REFERENCES branches(id),
      service_type TEXT NOT NULL,
      slot_date TEXT NOT NULL,
      slot_time TEXT NOT NULL,
      duration_min INTEGER NOT NULL DEFAULT 30,
      status TEXT NOT NULL DEFAULT 'confirmed',
      contact_name TEXT NOT NULL,
      contact_phone TEXT NOT NULL,
      attendees INTEGER NOT NULL DEFAULT 1,
      notes TEXT,
      deposit_minor INTEGER NOT NULL DEFAULT 0,
      deposit_status TEXT NOT NULL DEFAULT 'none',
      items_json TEXT NOT NULL DEFAULT '[]',
      converted_order_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      order_number TEXT UNIQUE NOT NULL,
      owner_token TEXT NOT NULL,
      user_id TEXT,
      branch_id TEXT NOT NULL REFERENCES branches(id),
      market_code TEXT NOT NULL DEFAULT 'eg',
      currency TEXT NOT NULL DEFAULT 'EGP',
      quote_id TEXT,
      booking_id TEXT,
      status TEXT NOT NULL DEFAULT 'awaiting_payment',
      payment_status TEXT NOT NULL DEFAULT 'created',
      fulfillment_method TEXT NOT NULL,
      contact_name TEXT NOT NULL,
      contact_phone TEXT NOT NULL,
      contact_email TEXT,
      shipping_address_json TEXT,
      gift_wrap_option TEXT,
      gift_message TEXT,
      total_minor INTEGER NOT NULL,
      deposit_applied_minor INTEGER NOT NULL DEFAULT 0,
      remaining_due_minor INTEGER NOT NULL,
      invoice_number TEXT UNIQUE,
      rate_snapshot_id TEXT,
      source_channel TEXT NOT NULL DEFAULT 'web',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_lines (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL,
      variant_id TEXT NOT NULL,
      unit_id TEXT,
      title_ar TEXT NOT NULL,
      title_en TEXT NOT NULL,
      karat INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      gross_micro_grams INTEGER NOT NULL,
      billable_micro_grams INTEGER NOT NULL,
      rate_sell_per_gram_minor INTEGER NOT NULL,
      metal_minor INTEGER NOT NULL,
      workmanship_minor INTEGER NOT NULL,
      stones_minor INTEGER NOT NULL,
      extras_minor INTEGER NOT NULL,
      discount_minor INTEGER NOT NULL,
      tax_minor INTEGER NOT NULL,
      line_total_minor INTEGER NOT NULL,
      snapshot_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payment_attempts (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id),
      idempotency_key TEXT UNIQUE NOT NULL,
      provider TEXT NOT NULL DEFAULT 'simulator',
      amount_minor INTEGER NOT NULL,
      currency TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      provider_reference TEXT,
      failure_reason TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payment_events (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      provider_event_id TEXT NOT NULL,
      order_id TEXT NOT NULL REFERENCES orders(id),
      attempt_id TEXT,
      event_type TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE (provider, provider_event_id)
    );

    CREATE TABLE IF NOT EXISTS deposit_allocations (
      id TEXT PRIMARY KEY,
      booking_id TEXT NOT NULL UNIQUE,
      order_id TEXT NOT NULL REFERENCES orders(id),
      amount_minor INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS transfers (
      id TEXT PRIMARY KEY,
      unit_id TEXT NOT NULL REFERENCES inventory_units(id),
      from_branch_id TEXT NOT NULL,
      to_branch_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'requested',
      weight_out_micro INTEGER,
      weight_in_micro INTEGER,
      notes TEXT,
      requested_by TEXT,
      approved_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS service_requests (
      id TEXT PRIMARY KEY,
      request_number TEXT UNIQUE NOT NULL,
      request_type TEXT NOT NULL,
      owner_token TEXT,
      contact_name TEXT NOT NULL,
      contact_phone TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'received',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS price_alerts (
      id TEXT PRIMARY KEY,
      contact TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'whatsapp',
      karat INTEGER NOT NULL,
      direction TEXT NOT NULL,
      threshold_minor INTEGER NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS stock_alerts (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      variant_id TEXT,
      contact TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS idempotency_keys (
      key TEXT PRIMARY KEY,
      scope TEXT NOT NULL,
      response_status INTEGER NOT NULL,
      response_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS outbox_events (
      id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      attempts INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT UNIQUE NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS email_outbox (
      id TEXT PRIMARY KEY,
      dedupe_key TEXT UNIQUE,
      user_id TEXT,
      recipient TEXT NOT NULL,
      template TEXT NOT NULL,
      locale TEXT NOT NULL DEFAULT 'ar',
      payload_json TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'pending',
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      provider_message_id TEXT,
      sent_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_log (
      id TEXT PRIMARY KEY,
      actor_id TEXT,
      actor_role TEXT,
      branch_id TEXT,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      reason TEXT,
      before_json TEXT,
      after_json TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS learn_articles (
      slug TEXT PRIMARY KEY,
      title_ar TEXT NOT NULL,
      title_en TEXT NOT NULL,
      excerpt_ar TEXT NOT NULL,
      excerpt_en TEXT NOT NULL,
      body_ar TEXT NOT NULL,
      body_en TEXT NOT NULL,
      author TEXT NOT NULL,
      reviewed_at TEXT NOT NULL,
      category_tag TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS policy_versions (
      slug TEXT PRIMARY KEY,
      version TEXT NOT NULL,
      effective_date TEXT NOT NULL,
      title_ar TEXT NOT NULL,
      title_en TEXT NOT NULL,
      body_ar TEXT NOT NULL,
      body_en TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_products_cat ON products(category_slug);
    CREATE INDEX IF NOT EXISTS idx_variants_prod ON variants(product_id);
    CREATE INDEX IF NOT EXISTS idx_units_var_status ON inventory_units(variant_id, status);
    CREATE INDEX IF NOT EXISTS idx_units_prod ON inventory_units(product_id);
    CREATE INDEX IF NOT EXISTS idx_bookings_slot ON bookings(branch_id, slot_date, slot_time, status);
    CREATE INDEX IF NOT EXISTS idx_orders_owner ON orders(owner_token);
    CREATE INDEX IF NOT EXISTS idx_rates_active ON rate_snapshots(is_active, recorded_at);
    CREATE INDEX IF NOT EXISTS idx_password_reset_user ON password_reset_tokens(user_id, expires_at);
    CREATE INDEX IF NOT EXISTS idx_email_outbox_status ON email_outbox(status, created_at);
  `);
}

/** Safely expire stale holds without touching newly renewed holds (version check!) */
export function releaseExpiredHolds() {
  const db = getDb();
  const now = nowIso();
  const expired = toPlainList<{ id: string; version: number }>(
    db
      .prepare("SELECT id, version FROM holds WHERE status = 'active' AND expires_at <= ?")
      .all(now)
  );
  for (const h of expired) {
    withTx((tx) => {
      tx.prepare(
        "UPDATE holds SET status = 'expired' WHERE id = ? AND version = ? AND status = 'active'"
      ).run(h.id, h.version);
      tx.prepare(
        `UPDATE inventory_units
         SET status = 'available', hold_id = NULL, hold_expires_at = NULL, updated_at = ?
         WHERE hold_id = ? AND hold_version = ? AND status = 'held'`
      ).run(now, h.id, h.version);
    });
  }
  return expired.length;
}

export function writeAudit(params: {
  actorId?: string | null;
  actorRole?: string | null;
  branchId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  reason?: string | null;
  before?: unknown;
  after?: unknown;
}) {
  const db = getDb();
  db.prepare(
    `INSERT INTO audit_log (id, actor_id, actor_role, branch_id, action, entity_type, entity_id, reason, before_json, after_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    newId("aud"),
    params.actorId ?? null,
    params.actorRole ?? null,
    params.branchId ?? null,
    params.action,
    params.entityType,
    params.entityId ?? null,
    params.reason ?? null,
    params.before !== undefined ? JSON.stringify(params.before) : null,
    params.after !== undefined ? JSON.stringify(params.after) : null,
    nowIso()
  );
}
