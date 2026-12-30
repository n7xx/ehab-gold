/**
 * Paymob Sandbox unit/integration tests.
 * Run: npx tsx --test tests/paymob.test.ts
 * Uses a throwaway SQLite file; no network, no real Paymob account.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

// Isolate the DB before importing any module that opens it.
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ehab-paymob-test-"));
process.env.DATABASE_PATH = path.join(tmpDir, "test.sqlite");
process.env.DEMO_MODE = "false";

const HMAC_SECRET = "test-hmac-secret-for-unit-tests-only";

async function load() {
  const config = await import("../src/services/payments/paymob-config");
  const hmac = await import("../src/services/payments/paymob-hmac");
  const client = await import("../src/services/payments/paymob-client");
  const webhook = await import("../src/services/payments/paymob-webhook");
  const db = await import("../src/lib/db");
  return { config, hmac, client, webhook, db };
}

function sampleObj(overrides: Record<string, unknown> = {}) {
  return {
    id: 987654321,
    amount_cents: 150000,
    created_at: "2026-12-29T18:00:00.000000",
    currency: "EGP",
    error_occured: false,
    has_parent_transaction: false,
    integration_id: 1234567,
    is_3d_secure: true,
    is_auth: false,
    is_capture: false,
    is_refunded: false,
    is_standalone_payment: true,
    is_voided: false,
    order: { id: 555000111, merchant_order_id: "pay_attempt_1" },
    owner: 424242,
    pending: false,
    source_data: { pan: "2346", sub_type: "MasterCard", type: "card" },
    success: true,
    merchant_order_id: "pay_attempt_1",
    ...overrides,
  };
}

function seedOrderAndAttempt(db: Awaited<ReturnType<typeof load>>["db"], suffix = "1") {
  const conn = db.getDb();
  const now = db.nowIso();
  conn
    .prepare(
      `INSERT OR IGNORE INTO branches (id, slug, name_ar, name_en, address_ar, address_en, phone, whatsapp)
       VALUES ('br_test','test','فرع','Branch','عنوان','Address','01000000000','01000000000')`
    )
    .run();
  conn
    .prepare(
      `INSERT INTO orders (id, order_number, owner_token, branch_id, currency, status, payment_status, fulfillment_method, contact_name, contact_phone, total_minor, remaining_due_minor, created_at, updated_at)
       VALUES (?,?,'owner-token-1','br_test','EGP','awaiting_payment','pending','pickup','Test Customer','01000000000',150000,150000,?,?)`
    )
    .run(`ord_paymob_${suffix}`, `EG-TEST-${suffix}`, now, now);
  conn
    .prepare(
      `INSERT INTO payment_attempts (id, order_id, idempotency_key, provider, amount_minor, currency, status, provider_reference, created_at, updated_at)
       VALUES (?,?,?,'paymob',150000,'EGP','pending',?,?,?)`
    )
    .run(
      `pay_attempt_${suffix}`,
      `ord_paymob_${suffix}`,
      `idem-paymob-${suffix}`,
      `55500011${suffix}`,
      now,
      now
    );
}

test("HMAC payload order and boolean rendering match the documented field list", async () => {
  const { hmac } = await load();
  const obj = sampleObj();
  const expectedPayload =
    "150000" +
    "2026-12-29T18:00:00.000000" +
    "EGP" +
    "false" + // error_occured
    "false" + // has_parent_transaction
    "987654321" +
    "1234567" +
    "true" + // is_3d_secure
    "false" + // is_auth
    "false" + // is_capture
    "false" + // is_refunded
    "true" + // is_standalone_payment
    "false" + // is_voided
    "555000111" + // order.id
    "424242" + // owner
    "false" + // pending
    "2346" + // source_data.pan
    "MasterCard" +
    "card" +
    "true"; // success
  assert.equal(hmac.buildPaymobHmacPayload(obj), expectedPayload);

  const expected = crypto
    .createHmac("sha512", HMAC_SECRET)
    .update(expectedPayload, "utf8")
    .digest("hex");
  assert.equal(hmac.computePaymobHmac(obj, HMAC_SECRET), expected);
  assert.equal(hmac.verifyPaymobHmac(obj, expected, HMAC_SECRET), true);
});

test("HMAC verification rejects wrong signature, tampered amount and missing hmac", async () => {
  const { hmac } = await load();
  const obj = sampleObj();
  const good = hmac.computePaymobHmac(obj, HMAC_SECRET);
  assert.equal(hmac.verifyPaymobHmac(obj, "0".repeat(128), HMAC_SECRET), false);
  assert.equal(hmac.verifyPaymobHmac(obj, "", HMAC_SECRET), false);
  assert.equal(hmac.verifyPaymobHmac(obj, null, HMAC_SECRET), false);
  assert.equal(hmac.verifyPaymobHmac(sampleObj({ amount_cents: 1 }), good, HMAC_SECRET), false);
  assert.equal(hmac.verifyPaymobHmac(obj, good, "another-secret"), false);
});

test("Config refuses live mode, live flag and live-looking keys; reports missing names", async () => {
  const { config } = await load();
  const base = {
    PAYMOB_MODE: "test",
    PAYMENTS_LIVE_ENABLED: "false",
    PAYMOB_SECRET_KEY: "sk_test_dummy",
    PAYMOB_PUBLIC_KEY: "pk_test_dummy",
    PAYMOB_HMAC_SECRET: "dummy",
    PAYMOB_INTEGRATION_IDS: "1234567, 7654321",
    APP_URL: "https://example.com",
  };
  const ok = config.getPaymobConfig(base);
  assert.equal(ok.mode, "test");
  assert.deepEqual(ok.integrationIds, [1234567, 7654321]);
  assert.equal(ok.baseUrl, "https://accept.paymob.com");

  assert.throws(
    () => config.getPaymobConfig({ ...base, PAYMOB_MODE: "live" }),
    /refused/
  );
  assert.throws(
    () => config.getPaymobConfig({ ...base, PAYMENTS_LIVE_ENABLED: "true" }),
    /refused/
  );
  assert.throws(
    () => config.getPaymobConfig({ ...base, PAYMOB_SECRET_KEY: "sk_live_dummy" }),
    /live key/
  );
  try {
    config.getPaymobConfig({ PAYMOB_MODE: "test", PAYMENTS_LIVE_ENABLED: "false" });
    assert.fail("should throw");
  } catch (err) {
    assert.ok(err instanceof config.PaymobConfigError);
    assert.ok(err.missing.includes("PAYMOB_SECRET_KEY"));
    assert.ok(err.missing.includes("PAYMOB_HMAC_SECRET"));
  }
});

test("Preview origin redirect + public webhook URL (2026-12-30 regression)", async () => {
  const { config } = await load();
  const cfg = config.getPaymobConfig(
    {
      PAYMOB_MODE: "test",
      PAYMENTS_LIVE_ENABLED: "false",
      PAYMOB_SECRET_KEY: "sk_test_dummy",
      PAYMOB_PUBLIC_KEY: "pk_test_dummy",
      PAYMOB_HMAC_SECRET: "hmac_dummy",
      PAYMOB_INTEGRATION_ID_CARD: "1234567",
      PAYMOB_NOTIFICATION_URL: "https://ehab-gold.vercel.app/api/payments/paymob/webhook",
    },
    "https://ehab-gold-preview.example.vercel.app"
  );
  assert.equal(cfg.appUrl, "https://ehab-gold-preview.example.vercel.app");
  assert.equal(
    cfg.notificationUrl,
    "https://ehab-gold.vercel.app/api/payments/paymob/webhook"
  );
  assert.equal(cfg.webhookUnreachable, false);
});

test("Intention request shape: Token header, piasters, urls, unified checkout URL", async () => {
  const { config, client } = await load();
  const cfg = config.getPaymobConfig({
    PAYMOB_MODE: "test",
    PAYMENTS_LIVE_ENABLED: "false",
    PAYMOB_SECRET_KEY: "sk_test_dummy",
    PAYMOB_PUBLIC_KEY: "pk_test_dummy",
    PAYMOB_HMAC_SECRET: "dummy",
    PAYMOB_INTEGRATION_ID_CARD: "1234567",
    APP_URL: "https://example.com",
  });

  let seenUrl = "";
  let seenInit: RequestInit | undefined;
  const fakeFetch = (async (url: string, init: RequestInit) => {
    seenUrl = String(url);
    seenInit = init;
    return new Response(
      JSON.stringify({ id: 111, intention_order_id: 555000111, client_secret: "csk_test_abc" }),
      { status: 201, headers: { "Content-Type": "application/json" } }
    );
  }) as typeof fetch;

  const intention = await client.createPaymobIntention(
    cfg,
    {
      amountCents: 150000,
      currency: "EGP",
      specialReference: "pay_attempt_1",
      billingData: {
        first_name: "Test",
        last_name: "Customer",
        phone_number: "01000000000",
        email: "NA",
        street: "NA",
        building: "NA",
        floor: "NA",
        apartment: "NA",
        city: "NA",
        country: "EGY",
        state: "NA",
      },
      notificationUrl: "https://example.com/api/payments/paymob/webhook",
      redirectionUrl: "https://example.com/eg/ar/payment/processing?orderId=ord_paymob_1",
    },
    fakeFetch
  );

  assert.equal(seenUrl, "https://accept.paymob.com/v1/intention/");
  const headers = seenInit?.headers as Record<string, string>;
  assert.equal(headers.Authorization, "Token sk_test_dummy");
  const sent = JSON.parse(String(seenInit?.body));
  assert.equal(sent.amount, 150000);
  assert.equal(sent.currency, "EGP");
  assert.deepEqual(sent.payment_methods, [1234567]);
  assert.equal(sent.special_reference, "pay_attempt_1");
  assert.equal(sent.notification_url, "https://example.com/api/payments/paymob/webhook");
  assert.match(sent.redirection_url, /\/payment\/processing/);
  assert.equal(
    intention.checkoutUrl,
    "https://accept.paymob.com/unifiedcheckout/?publicKey=pk_test_dummy&clientSecret=csk_test_abc"
  );
});

test("Webhook: wrong amount changes nothing; correct amount captures once; replay is idempotent", async () => {
  const { hmac, webhook, db } = await load();
  seedOrderAndAttempt(db);
  const conn = db.getDb();
  const orderState = () =>
    db.toPlain<{ status: string; payment_status: string; invoice_number: string | null }>(
      conn.prepare("SELECT status, payment_status, invoice_number FROM orders WHERE id = 'ord_paymob_1'").get()
    );
  const attemptStatus = () =>
    db.toPlain<{ status: string }>(
      conn.prepare("SELECT status FROM payment_attempts WHERE id = 'pay_attempt_1'").get()
    )?.status;

  // 1) Wrong amount (valid HMAC over the wrong amount): no order/attempt update.
  const wrongObj = sampleObj({ id: 111222333, amount_cents: 149999 });
  const wrong = webhook.processPaymobWebhook({
    type: "TRANSACTION",
    obj: wrongObj,
    receivedHmac: hmac.computePaymobHmac(wrongObj, HMAC_SECRET),
    hmacSecret: HMAC_SECRET,
    integrationIds: [1234567],
  });
  assert.equal(wrong.code, "PAYMOB_AMOUNT_MISMATCH_NEEDS_REVIEW");
  assert.equal(wrong.needsReview, true);
  assert.equal(orderState()?.payment_status, "pending");
  assert.equal(orderState()?.status, "awaiting_payment");
  assert.equal(attemptStatus(), "pending");

  // 2) Invalid HMAC: rejected before anything.
  const goodObj = sampleObj();
  const forged = webhook.processPaymobWebhook({
    type: "TRANSACTION",
    obj: goodObj,
    receivedHmac: "f".repeat(128),
    hmacSecret: HMAC_SECRET,
    integrationIds: [1234567],
  });
  assert.equal(forged.httpStatus, 401);
  assert.equal(orderState()?.payment_status, "pending");

  // 3) Correct signed success: captured exactly once.
  const goodHmac = hmac.computePaymobHmac(goodObj, HMAC_SECRET);
  const first = webhook.processPaymobWebhook({
    type: "TRANSACTION",
    obj: goodObj,
    receivedHmac: goodHmac,
    hmacSecret: HMAC_SECRET,
    integrationIds: [1234567],
  });
  assert.equal(first.code, "PAYMOB_PROCESSED");
  assert.equal(first.paymentStatus, "captured");
  assert.equal(orderState()?.status, "confirmed");
  assert.equal(attemptStatus(), "captured");
  const invoice = orderState()?.invoice_number;
  assert.ok(invoice);

  // 4) Exact replay (Paymob retry): duplicate, no second effect.
  const replay = webhook.processPaymobWebhook({
    type: "TRANSACTION",
    obj: goodObj,
    receivedHmac: goodHmac,
    hmacSecret: HMAC_SECRET,
    integrationIds: [1234567],
  });
  assert.equal(replay.duplicate, true);
  assert.equal(orderState()?.invoice_number, invoice);
  const events = db.toPlain<{ c: number }>(
    conn
      .prepare(
        "SELECT COUNT(*) AS c FROM payment_events WHERE provider = 'paymob' AND provider_event_id = 'paymob_txn_987654321'"
      )
      .get()
  );
  assert.equal(events?.c, 1);
});

test("Webhook: signed failure marks failed; signed void marks voided; neither captures", async () => {
  const { hmac, webhook, db } = await load();
  const conn = db.getDb();
  const state = (suffix: string) =>
    db.toPlain<{ status: string; payment_status: string; invoice_number: string | null }>(
      conn
        .prepare("SELECT status, payment_status, invoice_number FROM orders WHERE id = ?")
        .get(`ord_paymob_${suffix}`)
    );

  seedOrderAndAttempt(db, "2");
  const failObj = sampleObj({
    id: 987654322,
    success: false,
    error_occured: true,
    order: { id: 555000112, merchant_order_id: "pay_attempt_2" },
    merchant_order_id: "pay_attempt_2",
  });
  const fail = webhook.processPaymobWebhook({
    type: "TRANSACTION",
    obj: failObj,
    receivedHmac: hmac.computePaymobHmac(failObj, HMAC_SECRET),
    hmacSecret: HMAC_SECRET,
    integrationIds: [1234567],
  });
  assert.equal(fail.paymentStatus, "failed");
  assert.equal(state("2")?.payment_status, "failed");
  assert.equal(state("2")?.invoice_number, null);

  seedOrderAndAttempt(db, "3");
  const voidObj = sampleObj({
    id: 987654323,
    success: false,
    is_voided: true,
    order: { id: 555000113, merchant_order_id: "pay_attempt_3" },
    merchant_order_id: "pay_attempt_3",
  });
  const voided = webhook.processPaymobWebhook({
    type: "TRANSACTION",
    obj: voidObj,
    receivedHmac: hmac.computePaymobHmac(voidObj, HMAC_SECRET),
    hmacSecret: HMAC_SECRET,
    integrationIds: [1234567],
  });
  assert.equal(voided.paymentStatus, "voided");
  assert.equal(state("3")?.payment_status, "voided");
  assert.equal(state("3")?.invoice_number, null);
});

test("Reconcile: signed GET response params capture once; tampered params rejected", async () => {
  const { hmac, webhook, db } = await load();
  const conn = db.getDb();
  seedOrderAndAttempt(db, "4");
  const obj = sampleObj({
    id: 987654324,
    order: { id: 555000114, merchant_order_id: "pay_attempt_4" },
    merchant_order_id: "pay_attempt_4",
  });
  const signed = hmac.computePaymobHmac(obj, HMAC_SECRET);
  const params: Record<string, string> = {
    id: "987654324",
    amount_cents: "150000",
    created_at: "2026-12-29T18:00:00.000000",
    currency: "EGP",
    error_occured: "false",
    has_parent_transaction: "false",
    integration_id: "1234567",
    is_3d_secure: "true",
    is_auth: "false",
    is_capture: "false",
    is_refunded: "false",
    is_standalone_payment: "true",
    is_voided: "false",
    order_id: "555000114",
    owner: "424242",
    pending: "false",
    "source_data.pan": "2346",
    "source_data.sub_type": "MasterCard",
    "source_data.type": "card",
    success: "true",
    merchant_order_id: "pay_attempt_4",
    hmac: signed,
  };
  // Tampered amount with the original signature must not capture.
  const tampered = webhook.processPaymobWebhook({
    type: "TRANSACTION",
    obj: webhook.paymobObjFromResponseParams({ ...params, amount_cents: "1" }),
    receivedHmac: signed,
    hmacSecret: HMAC_SECRET,
    integrationIds: [1234567],
    source: "response_callback",
  });
  assert.equal(tampered.code, "PAYMOB_HMAC_INVALID");

  const first = webhook.processPaymobWebhook({
    type: "TRANSACTION",
    obj: webhook.paymobObjFromResponseParams(params),
    receivedHmac: signed,
    hmacSecret: HMAC_SECRET,
    integrationIds: [1234567],
    source: "response_callback",
  });
  assert.equal(first.paymentStatus, "captured");
  assert.equal(first.orderId, "ord_paymob_4");

  // A late webhook retry for the same transaction is an idempotent duplicate.
  const retry = webhook.processPaymobWebhook({
    type: "TRANSACTION",
    obj,
    receivedHmac: signed,
    hmacSecret: HMAC_SECRET,
    integrationIds: [1234567],
  });
  assert.equal(retry.duplicate, true);
  const events = db.toPlain<{ c: number }>(
    conn
      .prepare(
        "SELECT COUNT(*) AS c FROM payment_events WHERE provider = 'paymob' AND provider_event_id = 'paymob_txn_987654324'"
      )
      .get()
  );
  assert.equal(events?.c, 1);
});
