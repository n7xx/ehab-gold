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
