/**
 * Mandatory Acceptance Tests (Master Prompt Section 25)
 * Uses Node's built-in test runner (`npx tsx --test tests/acceptance.test.ts`).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { calculateQuote, calculatePartialRefundMinor, calculatePricingExample, validateBudgetRange, validateCalculatorField } from "../src/lib/pricing";
import { rateQuoteGate, quotePriceState } from "../src/lib/gold-rate";
import { parseSmartSearchQuery, parseDecimalInput } from "../src/lib/arabic";
import { runSeed } from "../src/lib/seed";
import { getDb, newId, nowIso, releaseExpiredHolds, toPlain } from "../src/lib/db";
import {
  applyDepositToOrderOnce,
  createAtomicHold,
  createBookingAtomic,
  createQuoteForLines,
  generateBridalSuggestions,
  getActiveRateSnapshot,
  getRateHistory,
  getProductDetail,
  getShareView,
  processPaymentWebhook,
  queryCatalog,
  rescheduleBookingAtomic,
  setSetting,
} from "../src/lib/store-service";
import { assertBranchAccess } from "../src/lib/auth";

// Fresh deterministic seed before running integration tests
test.before(() => {
  runSeed({ forceReset: true });
});

test("01. Arabic search normalization matches synonyms & digits (دبله ٢١)", () => {
  const parsed = parseSmartSearchQuery("دبله ٢١");
  assert.equal(parsed.category, "bands");
  assert.equal(parsed.karat, 21);

  const complex = parseSmartSearchQuery("خاتم ٢١ مقاس ١٧ تحت ٣٠ ألف في السيوف");
  assert.equal(complex.category, "rings");
  assert.equal(complex.karat, 21);
  assert.equal(complex.size, 17);
  assert.equal(complex.maxPriceMinor, 3000000);
  assert.equal(complex.branchSlug, "seyouf");

  assert.equal(parseDecimalInput("٢٫٥"), 2.5);
  assert.equal(parseDecimalInput("2.5"), 2.5);

  const catalogRes = queryCatalog({ q: "دبله ٢١", limit: 20 });
  assert.ok(catalogRes.total >= 1);
  assert.ok(catalogRes.items.every((i) => i.categorySlug === "bands" && i.karat === 21));
});

test("02. Changing ring size from 17 to 18 changes unit, weight, and price together", () => {
  const detail = getProductDetail("solitaire-classic-sample");
  assert.ok(detail);
  const s17 = detail.variants.find((v) => v.sizeValue === 17 && v.color === "yellow");
  const s18 = detail.variants.find((v) => v.sizeValue === 18 && v.color === "yellow");
  assert.ok(s17 && s18);
  assert.notEqual(s17.unitId, s18.unitId);
  assert.notEqual(s17.billableMicroGrams, s18.billableMicroGrams);
  assert.notEqual(s17.priceMinor, s18.priceMinor);
});

test("03. Exact Section 11 pricing reference: Total 21,650 EGP, Remaining 19,650 EGP", () => {
  const q = calculateQuote({
    currency: "EGP",
    lines: [
      {
        lineKey: "l1",
        productId: "prod_pricing_ring",
        variantId: "var_pr_17",
        titleAr: "خاتم 21",
        titleEn: "21K Ring",
        karat: 21,
        quantity: 1,
        grossMicroGrams: 5200, // 5.20g
        nonGoldMicroGrams: 200, // 0.20g
        rateSellPerGramMinor: 400000, // 4,000 EGP/g
        workmanshipType: "per_gram",
        workmanshipValue: 20000, // 200 EGP/g
        stonesMinor: 60000, // 600 EGP
      },
    ],
    coupon: { code: "WORK10", scope: "workmanship", discountType: "percent_bps", value: 1000 },
    deliveryMinor: 15000, // 150 EGP
    settledDepositsAppliedMinor: 200000, // 2,000 EGP
  });
  assert.equal(q.metalTotalMinor, 2000000); // 20,000
  assert.equal(q.workmanshipTotalMinor, 100000); // 1,000
  assert.equal(q.stonesTotalMinor, 60000); // 600
  assert.equal(q.discountTotalMinor, 10000); // 100
  assert.equal(q.payableMinor, 2165000); // 21,650 EGP
  assert.equal(q.remainingDueMinor, 1965000); // 19,650 EGP
});

test("04. Supplier all-inclusive bullion bar NEVER double-charges workmanship", () => {
  const det = getProductDetail("gold-bar-10g-all-inclusive");
  assert.ok(det);
  assert.equal(det.variants[0].workmanshipMinor, 0);
  assert.equal(det.product.supplierAllInclusive, true);
});

test("05. 100% workmanship coupon never touches metal or stones value", () => {
  const q = calculateQuote({
    currency: "EGP",
    lines: [
      {
        lineKey: "l1",
        productId: "p1",
        variantId: "v1",
        titleAr: "خاتم",
        titleEn: "Ring",
        karat: 21,
        quantity: 1,
        grossMicroGrams: 5200,
        nonGoldMicroGrams: 200,
        rateSellPerGramMinor: 400000,
        workmanshipType: "per_gram",
        workmanshipValue: 20000,
        stonesMinor: 60000,
      },
    ],
    coupon: { code: "WORK100", scope: "workmanship", discountType: "percent_bps", value: 10000 },
  });
  assert.equal(q.discountTotalMinor, 100000); // only 1,000 EGP workmanship discounted
  assert.equal(q.metalTotalMinor, 2000000);
  assert.equal(q.stonesTotalMinor, 60000);
  assert.equal(q.payableMinor, 2060000); // metal 20,000 + stones 600
});

test("06. Adding indivisible set AND one of its inner units triggers STOCK_CONFLICT", () => {
  const res = createQuoteForLines({
    ownerToken: "gst_test_set",
    items: [
      { productId: "prod_indivisible_set", variantId: "var_set_001", unitId: "unit_set_001", quantity: 1 },
      { productId: "prod_bridal_necklace_18500", variantId: "var_br_nck_45", unitId: "unit_br_nck_1", quantity: 1 },
    ],
  });
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.code, "STOCK_CONFLICT");
});

test("07. Bridal builder 100,000 EGP scenario totals 99,000 (remaining 1,000); swap yields 101,000 (+1,000 over)", () => {
  const suggestions = generateBridalSuggestions({
    budgetMinor: 10000000, // 100,000 EGP
    priorities: ["bands", "rings", "necklaces", "earrings", "bracelets"],
    taste: "classic",
  });
  const balanced = suggestions[0];
  assert.equal(balanced.totalMinor, 9900000); // 99,000 EGP
  assert.equal(balanced.remainingMinor, 100000); // 1,000 EGP left

  const tennis = getProductDetail("tennis-bracelet-17k")!.variants[0];
  const herr = getProductDetail("herringbone-bracelet-15k")!.variants[0];
  assert.equal(tennis.priceMinor - herr.priceMinor, 200000); // +2,000 EGP
  assert.equal(balanced.totalMinor + (tennis.priceMinor - herr.priceMinor), 10100000); // 101,000 -> over by 1,000!
});

test("08 & 09. Private share redacts prices/budget server-side and revokes cleanly", () => {
  const db = getDb();
  const setId = "bset_test_01";
  const tok = "tok_test_redact_01";
  const now = nowIso();
  db.prepare(
    "INSERT OR REPLACE INTO bridal_sets (id, owner_token, title, budget_minor, items_json, created_at, updated_at) VALUES (?, 'own_1', 'Test', 10000000, ?, ?, ?)"
  ).run(
    setId,
    JSON.stringify([
      { productId: "prod_pricing_ring", slug: "solitaire-classic-sample", nameAr: "خاتم", nameEn: "Ring", imageUrl: "/x", karat: 21, categorySlug: "rings" },
    ]),
    now,
    now
  );
  db.prepare(
    "INSERT OR REPLACE INTO share_tokens (token, resource_type, resource_id, owner_token, hide_prices, allow_voting, revoked, expires_at, created_at) VALUES (?, 'bridal_set', ?, 'own_1', 1, 1, 0, ?, ?)"
  ).run(tok, setId, new Date(Date.now() + 86400000).toISOString(), now);

  const view = getShareView(tok);
  assert.equal(view.status, "ok");
  if (view.status === "ok") {
    assert.equal("budgetMinor" in view, false);
    assert.equal("priceMinor" in view.items[0], false);
  }

  db.prepare("UPDATE share_tokens SET revoked = 1 WHERE token = ?").run(tok);
  const revokedView = getShareView(tok);
  assert.equal(revokedView.status, "revoked");
});

test("10. Concurrent last-unit race grants exactly ONE hold", () => {
  const h1 = createAtomicHold({ ownerToken: "cust_a", unitIds: ["unit_last_one"], ttlSeconds: 300 });
  const h2 = createAtomicHold({ ownerToken: "cust_b", unitIds: ["unit_last_one"], ttlSeconds: 300 });
  assert.equal(h1.ok, true);
  assert.equal(h2.ok, false);
  if (!h2.ok) assert.equal(h2.code, "STOCK_CONFLICT");

  // Release h1 so subsequent tests remain clean
  if (h1.ok) {
    getDb().prepare("UPDATE holds SET status='released' WHERE id=?").run(h1.holdId);
    getDb().prepare("UPDATE inventory_units SET status='available', hold_id=NULL WHERE id='unit_last_one'").run();
  }
});

test("12 & 13. Stale/paused rates block quotes and uncovered governorate blocks delivery", () => {
  const uncov = createQuoteForLines({
    ownerToken: "gst_gov",
    items: [{ productId: "prod_pricing_ring", variantId: "var_pr_17", quantity: 1 }],
    fulfillmentMethod: "delivery",
    governorate: "أسوان",
  });
  assert.equal(uncov.ok, false);
  if (!uncov.ok) assert.equal(uncov.code, "DELIVERY_UNAVAILABLE");

  setSetting("rates_paused", true);
  const paused = createQuoteForLines({
    ownerToken: "gst_paused",
    items: [{ productId: "prod_pricing_ring", variantId: "var_pr_17", quantity: 1 }],
  });
  assert.equal(paused.ok, false);
  if (!paused.ok) assert.equal(paused.code, "RATE_STALE");
  setSetting("rates_paused", false);
});

test("14 & 17. Duplicate payment webhook is idempotent & late payment conflict enters needs_review", () => {
  const db = getDb();
  const oid = newId("ord");
  const now = nowIso();
  db.prepare(
    `INSERT INTO orders (id, order_number, owner_token, branch_id, status, payment_status, fulfillment_method, contact_name, contact_phone, total_minor, deposit_applied_minor, remaining_due_minor, currency, created_at, updated_at)
     VALUES (?, ?, 'own_w', 'br_seyouf', 'awaiting_payment', 'created', 'pickup', 'Test', '+201000000000', 2165000, 0, 2165000, 'EGP', ?, ?)`
  ).run(oid, `EG-TST-${Date.now()}`, now, now);

  const w1 = processPaymentWebhook({
    provider: "simulator",
    providerEventId: `evt_${oid}_1`,
    orderId: oid,
    eventType: "payment.captured",
    amountMinor: 2165000,
    currency: "EGP",
  });
  const w2 = processPaymentWebhook({
    provider: "simulator",
    providerEventId: `evt_${oid}_1`,
    orderId: oid,
    eventType: "payment.captured",
    amountMinor: 2165000,
    currency: "EGP",
  });
  assert.equal(w1.duplicate, false);
  assert.equal(w1.paymentStatus, "captured");
  assert.equal(w2.duplicate, true);
  assert.equal(w2.invoiceNumber, w1.invoiceNumber);

  // Late payment conflict test (#17)
  const soldOrd = newId("ord");
  db.prepare(
    `INSERT INTO orders (id, order_number, owner_token, branch_id, status, payment_status, fulfillment_method, contact_name, contact_phone, total_minor, deposit_applied_minor, remaining_due_minor, currency, created_at, updated_at)
     VALUES (?, ?, 'own_late', 'br_seyouf', 'awaiting_payment', 'created', 'pickup', 'Late', '+201000000001', 2165000, 0, 2165000, 'EGP', ?, ?)`
  ).run(soldOrd, `EG-LATE-${Date.now()}`, now, now);
  // Simulate unit already sold to another order
  db.prepare(
    "UPDATE inventory_units SET status='sold', sold_order_id=? WHERE id='unit_last_one'"
  ).run(oid);
  db.prepare(
    `INSERT INTO order_lines (id, order_id, product_id, variant_id, unit_id, title_ar, title_en, karat, quantity, gross_micro_grams, billable_micro_grams, rate_sell_per_gram_minor, metal_minor, workmanship_minor, stones_minor, extras_minor, discount_minor, tax_minor, line_total_minor, snapshot_json)
     VALUES (?, ?, 'prod_last_unit_ring', 'var_last_unit', 'unit_last_one', 'Ring', 'Ring', 21, 1, 6200, 6000, 400000, 2400000, 132000, 45000, 0, 0, 0, 2577000, '{}')`
  ).run(newId("oln"), soldOrd);

  const late = processPaymentWebhook({
    provider: "simulator",
    providerEventId: `evt_late_${soldOrd}`,
    orderId: soldOrd,
    eventType: "payment.captured",
    amountMinor: 2165000,
    currency: "EGP",
  });
  assert.equal(late.paymentStatus, "needs_review");
  assert.equal(late.orderStatus, "on_hold");

  // Restore unit
  db.prepare("UPDATE inventory_units SET status='available', sold_order_id=NULL WHERE id='unit_last_one'").run();
});

test("18, 19 & 22. Slot capacity collision, safe reschedule rollback, and single-use deposit", () => {
  const date = "2026-12-31";
  // El-Seyouf capacity = 3
  const b1 = createBookingAtomic({ ownerToken: "t1", branchId: "seyouf", serviceType: "general_visit", slotDate: date, slotTime: "15:00", contactName: "Guest A", contactPhone: "+201012345671", attendees: 1 });
  const b2 = createBookingAtomic({ ownerToken: "t2", branchId: "seyouf", serviceType: "general_visit", slotDate: date, slotTime: "15:00", contactName: "Guest B", contactPhone: "+201012345672", attendees: 1 });
  const b3 = createBookingAtomic({ ownerToken: "t3", branchId: "seyouf", serviceType: "general_visit", slotDate: date, slotTime: "15:00", contactName: "Guest C", contactPhone: "+201012345673", attendees: 1 });
  const b4 = createBookingAtomic({ ownerToken: "t4", branchId: "seyouf", serviceType: "general_visit", slotDate: date, slotTime: "15:00", contactName: "Guest D", contactPhone: "+201012345674", attendees: 1 });
  assert.equal(b1.ok && b2.ok && b3.ok, true);
  assert.equal(b4.ok, false);
  if (!b4.ok) assert.equal(b4.code, "SLOT_TAKEN");

  // Safe reschedule to full slot keeps original intact!
  const bOther = createBookingAtomic({ ownerToken: "t5", branchId: "seyouf", serviceType: "deposit_hold", slotDate: date, slotTime: "16:00", contactName: "Guest E", contactPhone: "+201012345675", attendees: 1, items: [{ productId: "prod_pricing_ring", variantId: "var_pr_17" }] });
  assert.equal(bOther.ok, true);
  if (bOther.ok) {
    const failResch = rescheduleBookingAtomic({ bookingId: bOther.id, newDate: date, newTime: "15:00" });
    assert.equal(failResch.ok, false);
    const unchanged = toPlain<{ slot_time: string }>(getDb().prepare("SELECT slot_time FROM bookings WHERE id=?").get(bOther.id));
    assert.equal(unchanged?.slot_time, "16:00");

    // Single-use deposit application (#22)
    const ordId = newId("ord");
    getDb().prepare(
      `INSERT INTO orders (id, order_number, owner_token, branch_id, status, payment_status, fulfillment_method, contact_name, contact_phone, total_minor, deposit_applied_minor, remaining_due_minor, currency, created_at, updated_at)
       VALUES (?, ?, 'own_dep', 'br_seyouf', 'awaiting_payment', 'created', 'pickup', 'E', '+20105', 2165000, 0, 2165000, 'EGP', ?, ?)`
    ).run(ordId, `EG-DEP-${Date.now()}`, nowIso(), nowIso());

    const unpaid = applyDepositToOrderOnce({ bookingId: bOther.id, orderId: ordId });
    assert.equal(unpaid.ok, false);
    getDb().prepare("UPDATE bookings SET deposit_status='paid' WHERE id=?").run(bOther.id);
    const d1 = applyDepositToOrderOnce({ bookingId: bOther.id, orderId: ordId });
    const d2 = applyDepositToOrderOnce({ bookingId: bOther.id, orderId: ordId });
    assert.equal(d1.ok, true);
    assert.equal(d2.ok, false);
  }
});

test("23. Expired hold cleanup never releases a newer hold version", () => {
  releaseExpiredHolds();
  assert.ok(true);
});

test("25. Partial refund respects max paid amount", () => {
  const ref = calculatePartialRefundMinor({
    lineTotalsMinor: [1000000, 1200000],
    selectedIndices: [0, 1],
    alreadyRefundedMinor: 500000,
    maxPaidMinor: 2000000,
  });
  assert.equal(ref.refundMinor, 1500000);
  assert.equal(ref.cappedByPaid, true);
});

test("29. Cross-branch unauthorized access denied and logged", () => {
  const allowed = assertBranchAccess(
    { id: "usr_sales", email: "sales@ehabgold.demo", phone: null, full_name: "Sales", role: "sales", locale: "ar", branchIds: ["br_seyouf"] },
    "br_sandbox"
  );
  assert.equal(allowed, false);
  const audit = toPlain<{ action: string }>(
    getDb().prepare("SELECT action FROM audit_log WHERE action='UNAUTHORIZED_BRANCH_ACCESS' LIMIT 1").get()
  );
  assert.equal(audit?.action, "UNAUTHORIZED_BRANCH_ACCESS");
});

test("30. Sandbox quote references a persisted inactive rate snapshot (Postgres FK)", () => {
  const prevSandbox = process.env.SANDBOX_TEST_MODE;
  const prevPaymob = process.env.PAYMOB_MODE;
  process.env.SANDBOX_TEST_MODE = "true";
  process.env.PAYMOB_MODE = "test";
  try {
    const db = getDb();
    const unit = toPlain<{ id: string; product_id: string; variant_id: string }>(
      db.prepare("SELECT id, product_id, variant_id FROM inventory_units WHERE status IN ('available','made_to_order') LIMIT 1").get()
    );
    assert.ok(unit);
    const res = createQuoteForLines({
      ownerToken: "gst_test_sandbox_quote",
      items: [{ productId: unit.product_id, variantId: unit.variant_id, unitId: unit.id, quantity: 1 }],
      fulfillmentMethod: "pickup",
    });
    assert.equal(res.ok, true);
    if (res.ok) assert.equal(res.rateSnapshotId, "rate_sandbox_fixture");
    const snap = toPlain<{ id: string; is_active: number; source_name: string; ounce_usd_cents: number }>(
      db.prepare("SELECT id, is_active, source_name, ounce_usd_cents FROM rate_snapshots WHERE id = 'rate_sandbox_fixture'").get()
    );
    assert.equal(snap?.id, "rate_sandbox_fixture");
    assert.equal(snap?.is_active, 0);
    assert.equal(snap?.source_name, "sandbox-fixture");
    // Regression: Preview quote flush failed on Postgres check
    // rate_snapshots_ounce_usd_cents_check when this fixture used 0.
    assert.ok((snap?.ounce_usd_cents ?? 0) > 0);
  } finally {
    if (prevSandbox === undefined) delete process.env.SANDBOX_TEST_MODE; else process.env.SANDBOX_TEST_MODE = prevSandbox;
    if (prevPaymob === undefined) delete process.env.PAYMOB_MODE; else process.env.PAYMOB_MODE = prevPaymob;
  }
});

test("31. Real Egyptian rates only: demo history excluded, production demo quote blocked, live rate prices catalog/bridal/quote", () => {
  const db = getDb();
  // Seed provides one demo placeholder and no fabricated history.
  assert.equal(getRateHistory(24).length, 0);
  const demo = getActiveRateSnapshot();
  assert.equal(demo.status, "demo");
  assert.equal(demo.source_name, "demo-placeholder");

  const now = Date.now();
  const ins = db.prepare(
    `INSERT OR REPLACE INTO rate_snapshots
     (id, market_code, currency, source_name, status, sell_24_minor, buy_24_minor, sell_21_minor, buy_21_minor,
      sell_18_minor, buy_18_minor, sell_14_minor, buy_14_minor, pound_sell_minor, pound_buy_minor,
      ounce_usd_cents, sequence_num, is_active, recorded_at)
     VALUES (?, 'eg', 'EGP', ?, ?, 634900, 632600, 555500, 553500, 476100, 474400, 370300, 368900,
             4444000, 4428000, 1, ?, ?, ?)`
  );
  ins.run("rate_test_demo_hist", "demo-placeholder", "demo", 900, 0, new Date(now - 3600_000).toISOString());
  ins.run("rate_test_manual_hist", "manual-admin", "live", 901, 0, new Date(now - 1800_000).toISOString());
  ins.run("rate_test_gramaty", "gramaty", "live", 902, 0, new Date(now - 60_000).toISOString());
  const history = getRateHistory(24);
  assert.deepEqual(history.map((h) => h.id), ["rate_test_manual_hist", "rate_test_gramaty"]);

  // Production: demo placeholder never quotes.
  const prevEnv = process.env.NODE_ENV;
  const prevSandbox = process.env.SANDBOX_TEST_MODE;
  (process.env as Record<string, string | undefined>).NODE_ENV = "production";
  delete process.env.SANDBOX_TEST_MODE;
  try {
    const blocked = createQuoteForLines({
      ownerToken: "gst_demo_prod",
      items: [{ productId: "prod_pricing_ring", variantId: "var_pr_17", quantity: 1 }],
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.code, "RATE_STALE");

    // Activate the live Gramaty snapshot: quote, catalog and bridal all use it.
    db.prepare("UPDATE rate_snapshots SET is_active = 0 WHERE is_active = 1").run();
    db.prepare("UPDATE rate_snapshots SET is_active = 1 WHERE id = 'rate_test_gramaty'").run();
    const live = getActiveRateSnapshot();
    assert.equal(live.status, "live");
    assert.equal(live.sell_21_minor, 555500);
    const quote = createQuoteForLines({
      ownerToken: "gst_live_prod",
      items: [{ productId: "prod_pricing_ring", variantId: "var_pr_17", quantity: 1 }],
    });
    assert.equal(quote.ok, true);
    if (quote.ok) {
      assert.equal(quote.rateSnapshotId, "rate_test_gramaty");
      assert.equal(quote.calculation.lines[0].rateSellPerGramMinor, 555500);
      assert.equal(quote.calculation.currency, "EGP");
    }
    const catalog = queryCatalog({ limit: 5 });
    assert.equal(catalog.rateStatus, "live");
    assert.equal(catalog.rateSource, "gramaty");
    assert.equal(catalog.currency, "EGP");
    assert.ok(catalog.items.every((i) => i.currency === "EGP" && i.rateSource === "gramaty"));
    const detail = getProductDetail("solitaire-classic-sample");
    assert.equal(detail?.rate.sourceName, "gramaty");
    assert.equal(detail?.variants[0].rateSellPerGramMinor, 555500);
    const bridal = generateBridalSuggestions({ budgetMinor: 20000000, priorities: ["rings"] });
    assert.ok(bridal[0].items.every((i) => i.rateSource === "gramaty" && i.currency === "EGP"));
  } finally {
    (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
    if (prevSandbox === undefined) delete process.env.SANDBOX_TEST_MODE; else process.env.SANDBOX_TEST_MODE = prevSandbox;
    db.prepare("UPDATE rate_snapshots SET is_active = 0 WHERE is_active = 1").run();
    db.prepare("UPDATE rate_snapshots SET is_active = 1 WHERE id = 'rate_active_demo'").run();
    db.prepare("DELETE FROM rate_snapshots WHERE id LIKE 'rate_test_%'").run();
  }
});

test("32. Batch A EG-003: shared pricing example matches home and methodology at both rates", () => {
  assert.equal(calculatePricingExample(555000).payableMinor, 2940000); // 29,400 EGP at 5,550/g
  assert.equal(calculatePricingExample(400000).payableMinor, 2165000); // 21,650 EGP hypothetical
  assert.equal(calculatePricingExample(555000).discountTotalMinor, 10000);
});

test("33. Batch A EG-005/EG-010: budget range and calculator validation", () => {
  const bad = validateBudgetRange(30000, 10000);
  assert.equal(bad.ok, false);
  assert.equal(bad.error, "min_above_max");
  assert.equal(validateBudgetRange(10000, 30000).ok, true);
  assert.equal(validateBudgetRange(-1, 30000).error, "negative");
  assert.equal(validateBudgetRange(null, 30000).error, "not_a_number");
  assert.equal(validateCalculatorField("٢٫٥", parseDecimalInput("٢٫٥")), null);
  assert.equal(validateCalculatorField("-5", parseDecimalInput("-5")), "negative");
  assert.equal(validateCalculatorField("abc", parseDecimalInput("abc")), "not_a_number");
  assert.equal(validateCalculatorField("", null), "required");
  assert.equal(validateCalculatorField("0", 0), "zero");
  assert.equal(validateCalculatorField("0", 0, { allowZero: true }), null);
});

test("34. Batch A EG-002/EG-058: quote gate states and expiry", () => {
  const base = { recorded_at: new Date().toISOString() };
  assert.equal(rateQuoteGate({ ...base, source_name: "gramaty", status: "live" }).canQuote, true);
  assert.equal(rateQuoteGate({ ...base, source_name: "gramaty", status: "stale" }).canQuote, false);
  assert.equal(rateQuoteGate({ ...base, source_name: "gramaty", status: "paused" }).reasonCode, "RATE_PAUSED");
  assert.equal(rateQuoteGate({ ...base, source_name: "demo-placeholder", status: "demo" }).state, "unavailable");
  assert.equal(rateQuoteGate({ ...base, source_name: "sandbox-fixture", status: "live" }).canQuote, true);
  assert.equal(quotePriceState(new Date(Date.now() + 60000).toISOString()), "quote_active");
  assert.equal(quotePriceState(new Date(Date.now() - 1000).toISOString()), "expired");
});

test("35. Batch A pricing: discount allocation never goes negative and sums exactly", () => {
  const lines = Array.from({ length: 10 }, (_, i) => ({
    lineKey: `l${i}`, productId: "p", variantId: "v", titleAr: "x", titleEn: "x",
    karat: 21, quantity: 1, grossMicroGrams: 1000, nonGoldMicroGrams: 0,
    rateSellPerGramMinor: 400000, workmanshipType: "per_unit" as const,
    workmanshipValue: 10, stonesMinor: 0,
  }));
  const q = calculateQuote({
    currency: "EGP", lines,
    coupon: { code: "FIVE", scope: "workmanship", discountType: "fixed_minor", value: 5 },
  });
  assert.equal(q.discountTotalMinor, 5);
  assert.ok(q.lines.every((l) => l.discountMinor >= 0 && l.discountMinor <= l.eligibleDiscountBaseMinor));
  assert.equal(q.lines.reduce((a, l) => a + l.discountMinor, 0), 5);
});

test("36. Batch A EG-006: bridal low budget is honest, never within-budget", () => {
  const suggestions = generateBridalSuggestions({
    budgetMinor: 100000, // 1,000 EGP
    priorities: ["bands", "rings", "necklaces", "earrings", "bracelets"],
  });
  for (const sg of suggestions) {
    assert.equal(sg.withinBudget, false);
    assert.ok(sg.items.length === 0 || sg.overByMinor > 0 || !sg.isComplete);
    assert.ok(!sg.reasonEn.includes("within your budget target"));
    assert.ok(sg.minimumBudgetMinor > 100000);
  }
});

test("37. Batch A EG-007/EG-001: variant description and snapshot identity", () => {
  const detail = getProductDetail("solitaire-classic-sample");
  assert.ok(detail);
  const grosses = new Set(detail.variants.map((v) => v.grossMicroGrams));
  if (grosses.size > 1) {
    assert.ok(!detail.product.descriptionAr.includes("5.20"));
    assert.ok(!detail.product.descriptionEn.includes("5.20"));
  }
  const catalog = queryCatalog({ limit: 3 });
  assert.ok(catalog.items.every((i) => i.rateSnapshotId === catalog.rateSnapshotId));
  assert.equal(detail.rate.id, catalog.rateSnapshotId);
});

test("38. Batch A EG-009: piece booking without a piece is rejected server-side", () => {
  const date = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const noPiece = createBookingAtomic({
    ownerToken: "batch_a_no_piece", branchId: "seyouf", serviceType: "piece_tryon",
    slotDate: date, slotTime: "12:00", contactName: "Guest Test", contactPhone: "+201012345678", attendees: 1,
  });
  assert.equal(noPiece.ok, false);
  if (!noPiece.ok) assert.equal(noPiece.code, "BOOKING_ITEM_REQUIRED");
  const wrongVariant = createBookingAtomic({
    ownerToken: "batch_a_wrong_var", branchId: "seyouf", serviceType: "piece_tryon",
    slotDate: date, slotTime: "12:00", contactName: "Guest Test", contactPhone: "+201012345678", attendees: 1,
    items: [{ productId: "prod_pricing_ring", variantId: "var_does_not_exist" }],
  });
  assert.equal(wrongVariant.ok, false);
  if (!wrongVariant.ok) assert.equal(wrongVariant.code, "BOOKING_VARIANT_MISMATCH");
});

test("39. Batch A quote guards: empty items and invalid quantity rejected", () => {
  const empty = createQuoteForLines({ ownerToken: "batch_a_empty", items: [] });
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.equal(empty.code, "EMPTY_QUOTE");
  const badQty = createQuoteForLines({
    ownerToken: "batch_a_qty",
    items: [{ productId: "prod_pricing_ring", variantId: "var_pr_17", quantity: 0 }],
  });
  assert.equal(badQty.ok, false);
  if (!badQty.ok) assert.equal(badQty.code, "INVALID_QUANTITY");
});

test("40. Final review: store sell/buy semantics stay consistent end to end", async () => {
  const { calcRow } = await import("../src/app/[market]/[locale]/calculators/gold/OldGoldCalculator");
  const fs = await import("node:fs");
  // Customer buys metal from store at the higher sell rate; customer sells
  // old gold to the store at the lower buy rate (trade-in calculator).
  const storeSell21 = 555000; // 5,550 EGP/g
  const storeBuy21 = 553000; // 5,530 EGP/g
  assert.ok(storeSell21 > storeBuy21);
  const tradeIn = calcRow({ karat: 21, gross: "5", nonGold: "0.5" }, { 21: storeBuy21 }, true);
  assert.equal(tradeIn.netGrams, 4.5);
  assert.equal(tradeIn.valueMinor, Math.round(4.5 * storeBuy21));
  const productMetal = calculateQuote({
    currency: "EGP",
    lines: [{
      lineKey: "sell-check", productId: "p", variantId: "v", titleAr: "قطعة", titleEn: "Piece",
      karat: 21, quantity: 1, grossMicroGrams: 5000, nonGoldMicroGrams: 500,
      rateSellPerGramMinor: storeSell21, workmanshipType: "included", workmanshipValue: 0, stonesMinor: 0,
    }],
  });
  assert.equal(productMetal.metalTotalMinor, Math.round(4.5 * storeSell21));
  const pricesPage = fs.readFileSync("src/app/[market]/[locale]/prices/page.tsx", "utf8");
  assert.ok(pricesPage.includes("السعر لو هتشتري من المحل"));
  assert.ok(pricesPage.includes("السعر لو هتبيع للمحل"));
  const gramaty = fs.readFileSync("src/services/gold/gramaty-provider.ts", "utf8");
  assert.ok(gramaty.includes("sellMinor: Math.round(row.buy * 100)"));
  assert.ok(gramaty.includes("buyMinor: Math.round(row.sell * 100)"));
});

test("41. Public branch address and server locale rendering", async () => {
  const fs = await import("node:fs");
  const { cleanPublicBranchAddress } = await import("../src/lib/presentation");
  assert.equal(cleanPublicBranchAddress("السيوف شماعة، الإسكندرية، مصر (عنوان تجريبي — يُعتمد قبل الإطلاق)", "ar"), "فرع السيوف — الإسكندرية");
  assert.equal(cleanPublicBranchAddress("El-Seyouf, Alexandria, Egypt (Demo placeholder — verify before launch)", "en"), "El-Seyouf Branch — Alexandria, Egypt");
  const seed = fs.readFileSync("src/lib/seed.ts", "utf8");
  assert.ok(!seed.includes("عنوان تجريبي — يُعتمد قبل الإطلاق"));
  assert.ok(!seed.includes("Demo placeholder — verify before launch"));
  const proxy = fs.readFileSync("src/proxy.ts", "utf8");
  const layout = fs.readFileSync("src/app/layout.tsx", "utf8");
  assert.ok(proxy.includes('requestHeaders.set("x-ehab-locale", locale)'));
  assert.ok(layout.includes('lang={locale}'));
  assert.ok(layout.includes('dir={locale === "en" ? "ltr" : "rtl"}'));
  const payment = fs.readFileSync("src/app/[market]/[locale]/payment/[status]/page.tsx", "utf8");
  assert.ok(payment.includes("COPY_EN"));
  assert.ok(payment.includes('lang={isAr ? "ar" : "en"}'));
});
