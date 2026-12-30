-- ==========================================================================
-- EHAB GOLD | قصر مجوهرات إيهاب وأخواته
-- Production PostgreSQL DDL Schema (Matches SQLite runtime schema 1:1)
-- ==========================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Identity & Access Control
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE,
  phone TEXT UNIQUE,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer'
    CHECK (role IN ('customer','sales','inventory','pricing','finance','content','support','admin')),
  locale TEXT NOT NULL DEFAULT 'ar',
  marketing_consent BOOLEAN NOT NULL DEFAULT FALSE,
  mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
  open_hour INT NOT NULL DEFAULT 11,
  close_hour INT NOT NULL DEFAULT 22,
  is_public BOOLEAN NOT NULL DEFAULT TRUE,
  is_sandbox BOOLEAN NOT NULL DEFAULT FALSE,
  slot_capacity INT NOT NULL DEFAULT 3,
  maps_url TEXT,
  coordinates TEXT
);

CREATE TABLE IF NOT EXISTS branch_memberships (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, branch_id)
);

-- 2. Markets & Catalog
CREATE TABLE IF NOT EXISTS markets (
  code TEXT PRIMARY KEY,
  currency TEXT NOT NULL,
  minor_digits INT NOT NULL DEFAULT 2,
  timezone TEXT NOT NULL,
  shipping_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  demo_only BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  group_type TEXT NOT NULL CHECK (group_type IN ('jewelry','bullion')),
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  description_ar TEXT,
  description_en TEXT,
  image_url TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0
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
  karat INT NOT NULL CHECK (karat IN (14,18,21,24)),
  color TEXT NOT NULL DEFAULT 'yellow',
  style_tags TEXT NOT NULL DEFAULT 'classic',
  occasion_tags TEXT NOT NULL DEFAULT '',
  is_standard_qty BOOLEAN NOT NULL DEFAULT FALSE,
  is_pair_bands BOOLEAN NOT NULL DEFAULT FALSE,
  is_indivisible_set BOOLEAN NOT NULL DEFAULT FALSE,
  is_made_to_order BOOLEAN NOT NULL DEFAULT FALSE,
  supplier_all_inclusive BOOLEAN NOT NULL DEFAULT FALSE,
  workmanship_type TEXT NOT NULL CHECK (workmanship_type IN ('per_gram','per_unit','percent','included')),
  workmanship_value INT NOT NULL DEFAULT 0,
  stones_minor INT NOT NULL DEFAULT 0,
  stones_desc_ar TEXT,
  stones_desc_en TEXT,
  dimensions_ar TEXT,
  dimensions_en TEXT,
  clasp_ar TEXT,
  clasp_en TEXT,
  package_contents_ar TEXT,
  package_contents_en TEXT,
  piece_count INT NOT NULL DEFAULT 1,
  image_url TEXT NOT NULL,
  gallery_json TEXT NOT NULL DEFAULT '[]',
  search_tokens TEXT NOT NULL DEFAULT '',
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_new BOOLEAN NOT NULL DEFAULT FALSE,
  is_bestseller BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','draft','discontinued')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS variants (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  sku TEXT UNIQUE NOT NULL,
  label_ar TEXT NOT NULL,
  label_en TEXT NOT NULL,
  size_value NUMERIC(5,2),
  length_cm NUMERIC(5,2),
  color TEXT NOT NULL DEFAULT 'yellow',
  karat INT NOT NULL,
  gross_micro_grams INT NOT NULL CHECK (gross_micro_grams > 0),
  non_gold_micro_grams INT NOT NULL DEFAULT 0,
  image_url TEXT,
  UNIQUE (product_id, sku)
);

-- 3. Physical Inventory Units & Components (for indivisible sets)
CREATE TABLE IF NOT EXISTS inventory_units (
  id TEXT PRIMARY KEY,
  unit_code TEXT UNIQUE NOT NULL,
  variant_id TEXT NOT NULL REFERENCES variants(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  branch_id TEXT NOT NULL REFERENCES branches(id),
  gross_micro_grams INT NOT NULL CHECK (gross_micro_grams > 0),
  non_gold_micro_grams INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'available'
    CHECK (status IN ('available','held','allocated','sold','in_transfer','inspection','repair','quarantined','made_to_order')),
  quantity INT NOT NULL DEFAULT 1 CHECK (quantity >= 0),
  certificate_code TEXT,
  hold_id TEXT,
  hold_version INT NOT NULL DEFAULT 0,
  hold_expires_at TIMESTAMPTZ,
  sold_order_id TEXT,
  weighed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS unit_components (
  set_product_id TEXT NOT NULL REFERENCES products(id),
  component_unit_id TEXT NOT NULL REFERENCES inventory_units(id),
  PRIMARY KEY (set_product_id, component_unit_id)
);

-- 4. Gold Rate Snapshots & Rules
CREATE TABLE IF NOT EXISTS rate_snapshots (
  id TEXT PRIMARY KEY,
  market_code TEXT NOT NULL DEFAULT 'eg',
  currency TEXT NOT NULL DEFAULT 'EGP',
  source_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('live','stale','paused','demo')),
  sell_24_minor INT NOT NULL CHECK (sell_24_minor > 0),
  buy_24_minor INT NOT NULL CHECK (buy_24_minor > 0),
  sell_21_minor INT NOT NULL CHECK (sell_21_minor > 0),
  buy_21_minor INT NOT NULL CHECK (buy_21_minor > 0),
  sell_18_minor INT NOT NULL CHECK (sell_18_minor > 0),
  buy_18_minor INT NOT NULL CHECK (buy_18_minor > 0),
  sell_14_minor INT NOT NULL CHECK (sell_14_minor > 0),
  buy_14_minor INT NOT NULL CHECK (buy_14_minor > 0),
  pound_sell_minor INT NOT NULL CHECK (pound_sell_minor > 0),
  pound_buy_minor INT NOT NULL CHECK (pound_buy_minor > 0),
  ounce_usd_cents INT NOT NULL CHECK (ounce_usd_cents > 0),
  sequence_num BIGINT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rate_proposals (
  id TEXT PRIMARY KEY,
  proposed_by TEXT NOT NULL REFERENCES users(id),
  approved_by TEXT REFERENCES users(id),
  sell_21_minor INT NOT NULL,
  buy_21_minor INT NOT NULL,
  sell_24_minor INT NOT NULL,
  buy_24_minor INT NOT NULL,
  sell_18_minor INT NOT NULL,
  buy_18_minor INT NOT NULL,
  sell_14_minor INT NOT NULL,
  buy_14_minor INT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','expired')),
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS promotions (
  code TEXT PRIMARY KEY,
  title_ar TEXT NOT NULL,
  title_en TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('workmanship','extras','total_excl_metal')),
  discount_type TEXT NOT NULL CHECK (discount_type IN ('percent_bps','fixed_minor')),
  value INT NOT NULL CHECK (value > 0),
  max_discount_minor INT,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ
);

-- 5. Quotes, Holds, Orders, Payments (Strict Separation of State Machines)
CREATE TABLE IF NOT EXISTS quotes (
  id TEXT PRIMARY KEY,
  owner_token TEXT NOT NULL,
  market_code TEXT NOT NULL DEFAULT 'eg',
  currency TEXT NOT NULL DEFAULT 'EGP',
  rate_snapshot_id TEXT NOT NULL REFERENCES rate_snapshots(id),
  payload_json JSONB NOT NULL,
  payable_minor INT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','expired','superseded','converted')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS holds (
  id TEXT PRIMARY KEY,
  owner_token TEXT NOT NULL,
  quote_id TEXT REFERENCES quotes(id),
  booking_id TEXT,
  version INT NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','released','converted','expired')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  order_number TEXT UNIQUE NOT NULL,
  owner_token TEXT NOT NULL,
  user_id TEXT REFERENCES users(id),
  branch_id TEXT NOT NULL REFERENCES branches(id),
  market_code TEXT NOT NULL DEFAULT 'eg',
  currency TEXT NOT NULL DEFAULT 'EGP',
  quote_id TEXT REFERENCES quotes(id),
  booking_id TEXT,
  status TEXT NOT NULL DEFAULT 'awaiting_payment'
    CHECK (status IN ('awaiting_payment','confirmed','preparing','ready','shipped','delivered','collected','cancelled','on_hold','partially_fulfilled','returned')),
  payment_status TEXT NOT NULL DEFAULT 'created'
    CHECK (payment_status IN ('created','pending','authorized','captured','partly_refunded','refunded','failed','voided','disputed','needs_review')),
  fulfillment_method TEXT NOT NULL CHECK (fulfillment_method IN ('delivery','pickup')),
  contact_name TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  contact_email TEXT,
  shipping_address_json JSONB,
  gift_wrap_option TEXT,
  gift_message TEXT,
  total_minor INT NOT NULL,
  deposit_applied_minor INT NOT NULL DEFAULT 0,
  remaining_due_minor INT NOT NULL,
  invoice_number TEXT UNIQUE,
  rate_snapshot_id TEXT REFERENCES rate_snapshots(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_lines (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  product_id TEXT NOT NULL,
  variant_id TEXT NOT NULL,
  unit_id TEXT,
  title_ar TEXT NOT NULL,
  title_en TEXT NOT NULL,
  karat INT NOT NULL,
  quantity INT NOT NULL,
  gross_micro_grams INT NOT NULL,
  billable_micro_grams INT NOT NULL,
  rate_sell_per_gram_minor INT NOT NULL,
  metal_minor INT NOT NULL,
  workmanship_minor INT NOT NULL,
  stones_minor INT NOT NULL,
  extras_minor INT NOT NULL,
  discount_minor INT NOT NULL,
  tax_minor INT NOT NULL,
  line_total_minor INT NOT NULL,
  snapshot_json JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS payment_attempts (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  idempotency_key TEXT UNIQUE NOT NULL,
  provider TEXT NOT NULL DEFAULT 'simulator',
  amount_minor INT NOT NULL,
  currency TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  provider_reference TEXT,
  failure_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payment_events (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  provider_event_id TEXT NOT NULL,
  order_id TEXT NOT NULL REFERENCES orders(id),
  attempt_id TEXT,
  event_type TEXT NOT NULL,
  payload_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, provider_event_id)
);

CREATE TABLE IF NOT EXISTS deposit_allocations (
  id TEXT PRIMARY KEY,
  booking_id TEXT NOT NULL UNIQUE,
  order_id TEXT NOT NULL REFERENCES orders(id),
  amount_minor INT NOT NULL CHECK (amount_minor > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  booking_number TEXT UNIQUE NOT NULL,
  access_token TEXT NOT NULL,
  owner_token TEXT NOT NULL,
  user_id TEXT REFERENCES users(id),
  branch_id TEXT NOT NULL REFERENCES branches(id),
  service_type TEXT NOT NULL,
  slot_date TEXT NOT NULL,
  slot_time TEXT NOT NULL,
  duration_min INT NOT NULL DEFAULT 30,
  status TEXT NOT NULL DEFAULT 'confirmed'
    CHECK (status IN ('draft','requested','confirmed','checked_in','completed','rejected','cancelled','no_show','expired')),
  contact_name TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  attendees INT NOT NULL DEFAULT 1,
  notes TEXT,
  deposit_minor INT NOT NULL DEFAULT 0,
  deposit_status TEXT NOT NULL DEFAULT 'none'
    CHECK (deposit_status IN ('none','pending','paid','applied','refund_pending','refunded')),
  items_json JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Bridal Sets & Private Sharing
CREATE TABLE IF NOT EXISTS bridal_sets (
  id TEXT PRIMARY KEY,
  owner_token TEXT NOT NULL,
  user_id TEXT REFERENCES users(id),
  title TEXT NOT NULL,
  budget_minor INT NOT NULL,
  taste_tag TEXT,
  items_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS share_tokens (
  token TEXT PRIMARY KEY,
  resource_type TEXT NOT NULL CHECK (resource_type IN ('bridal_set','wishlist')),
  resource_id TEXT NOT NULL,
  owner_token TEXT NOT NULL,
  hide_prices BOOLEAN NOT NULL DEFAULT TRUE,
  allow_voting BOOLEAN NOT NULL DEFAULT TRUE,
  revoked BOOLEAN NOT NULL DEFAULT FALSE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Operations, Audit, Outbox, Idempotency
CREATE TABLE IF NOT EXISTS idempotency_keys (
  key TEXT PRIMARY KEY,
  scope TEXT NOT NULL,
  response_status INT NOT NULL,
  response_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS outbox_events (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  payload_json JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','delivered','failed')),
  attempts INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
  before_json JSONB,
  after_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_slug);
CREATE INDEX IF NOT EXISTS idx_units_variant_status ON inventory_units(variant_id, status);
CREATE INDEX IF NOT EXISTS idx_bookings_slot ON bookings(branch_id, slot_date, slot_time, status);
CREATE INDEX IF NOT EXISTS idx_orders_owner ON orders(owner_token);

-- Tables present in the SQLite runtime that were missing from this schema.
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value_json JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS carts (
  id TEXT PRIMARY KEY,
  owner_token TEXT NOT NULL UNIQUE,
  market_code TEXT NOT NULL DEFAULT 'eg',
  coupon_code TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS cart_lines (
  id TEXT PRIMARY KEY,
  cart_id TEXT NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id),
  variant_id TEXT NOT NULL REFERENCES variants(id),
  unit_id TEXT,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1),
  options_json JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS wishlists (
  id TEXT PRIMARY KEY,
  owner_token TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS wishlist_items (
  id TEXT PRIMARY KEY,
  wishlist_id TEXT NOT NULL REFERENCES wishlists(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id),
  variant_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (wishlist_id, product_id)
);
CREATE TABLE IF NOT EXISTS share_votes (
  id TEXT PRIMARY KEY,
  share_token TEXT NOT NULL REFERENCES share_tokens(token) ON DELETE CASCADE,
  item_id TEXT NOT NULL,
  voter_name TEXT NOT NULL,
  vote TEXT NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS transfers (
  id TEXT PRIMARY KEY,
  unit_id TEXT NOT NULL REFERENCES inventory_units(id),
  from_branch_id TEXT NOT NULL,
  to_branch_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested',
  weight_out_micro BIGINT,
  weight_in_micro BIGINT,
  notes TEXT,
  requested_by TEXT,
  approved_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS service_requests (
  id TEXT PRIMARY KEY,
  request_number TEXT UNIQUE NOT NULL,
  request_type TEXT NOT NULL,
  owner_token TEXT,
  contact_name TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  payload_json JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'received',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS price_alerts (
  id TEXT PRIMARY KEY,
  contact TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'whatsapp',
  karat INTEGER NOT NULL CHECK (karat IN (14,18,21,22,24)),
  direction TEXT NOT NULL,
  threshold_minor BIGINT NOT NULL CHECK (threshold_minor > 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS stock_alerts (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  variant_id TEXT,
  contact TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
  reviewed_at TIMESTAMPTZ NOT NULL,
  category_tag TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS policy_versions (
  slug TEXT PRIMARY KEY,
  version TEXT NOT NULL,
  effective_date DATE NOT NULL,
  title_ar TEXT NOT NULL,
  title_en TEXT NOT NULL,
  body_ar TEXT NOT NULL,
  body_en TEXT NOT NULL
);

-- Exactly one active gold rate per market.
CREATE UNIQUE INDEX IF NOT EXISTS idx_one_active_rate
  ON rate_snapshots(market_code) WHERE is_active;
CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_owner ON bookings(owner_token);
CREATE INDEX IF NOT EXISTS idx_holds_expiry ON holds(status, expires_at);
CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_outbox_pending ON outbox_events(status, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cart_lines_cart ON cart_lines(cart_id);
-- EHAB GOLD migration 002: transactional email outbox + password recovery.
-- Idempotent DDL (IF NOT EXISTS); mirrors the SQLite runtime schema.
-- No foreign keys on purpose: pg-sync flushes changed rows table by table,
-- so these tables must never block on flush ordering.

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS email_outbox (
  id TEXT PRIMARY KEY,
  dedupe_key TEXT UNIQUE,
  user_id TEXT,
  recipient TEXT NOT NULL,
  template TEXT NOT NULL
    CHECK (template IN ('welcome','password_reset','order_confirmation','booking_confirmation')),
  locale TEXT NOT NULL DEFAULT 'ar',
  payload_json JSONB NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','sent','failed','not_configured')),
  attempts INT NOT NULL DEFAULT 0,
  last_error TEXT,
  provider_message_id TEXT,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_user
  ON password_reset_tokens(user_id, expires_at);
CREATE INDEX IF NOT EXISTS idx_email_outbox_status
  ON email_outbox(status, created_at);
