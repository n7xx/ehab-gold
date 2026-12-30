/**
 * Deep UX Audit v1 — path A focused tests (UX-001..006, 023..026,
 * 039..048, 079, 080; T02, T03, T07–T15 server-side guards).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { runSeed } from "../src/lib/seed";
import { getDb } from "../src/lib/db";
import {
  createBookingAtomic,
  createQuoteForLines,
  getBranchSlots,
  getCouponStatus,
  getProductDetail,
} from "../src/lib/store-service";
import {
  isPurchasableAvailability,
  isSlotInPastCairo,
  parsePairSize,
  preservedQueryString,
  validatePairCustomization,
} from "../src/lib/ux-integrity";
import { getCairoDateString } from "../src/lib/format";

test.before(() => {
  runSeed({ forceReset: true });
});

test("UX-002 eligibility: only in_stock and made_to_order are purchasable", () => {
  assert.equal(isPurchasableAvailability("in_stock"), true);
  assert.equal(isPurchasableAvailability("made_to_order"), true);
  assert.equal(isPurchasableAvailability("transfer"), false);
  assert.equal(isPurchasableAvailability("out_of_stock"), false);
  assert.equal(isPurchasableAvailability(undefined), false);
});

test("UX-001/079/080 preserved query keeps variant/service, drops other keys", () => {
  const qs = preservedQueryString("?service=piece_tryon&productId=p1&variantId=var_pr_18&phone=0100&q=x");
  assert.ok(qs.includes("service=piece_tryon"));
  assert.ok(qs.includes("variantId=var_pr_18"));
  assert.ok(qs.includes("productId=p1"));
  assert.equal(qs.includes("phone"), false);
});

test("UX-003 pair sizes: Arabic digits and halves valid, abc/empty/0/out rejected", () => {
  assert.equal(parsePairSize("٢٠"), 20);
  assert.equal(parsePairSize("15.5"), 15.5);
  assert.equal(parsePairSize("abc"), null);
  assert.equal(parsePairSize(""), null);
  assert.equal(parsePairSize("0"), null);
  assert.equal(parsePairSize("30"), null);
  const bad = validatePairCustomization({ sizeHis: "abc", sizeHer: "" });
  assert.equal(bad.ok, false);
  const good = validatePairCustomization({ sizeHis: "٢٠", sizeHer: "15", engraveHis: "A & M", engraveHer: "٢٠٢٦" });
  assert.equal(good.ok, true);
  if (good.ok) {
    assert.equal(good.value.sizeHis, 20);
    assert.equal(good.value.sizeHer, 15);
  }
});

test("UX-002/T07 transfer variant cannot be quoted even with its unitId", () => {
  const detail = getProductDetail("solitaire-classic-sample");
  assert.ok(detail);
  const white = detail.variants.find((v) => v.sku === "EG-RNG-001-S17W");
  assert.ok(white);
  assert.equal(white.availabilityState, "transfer");
  const res = createQuoteForLines({
    ownerToken: "deepux_transfer",
    items: [{ productId: detail.product.id, variantId: white.id, unitId: white.unitId, quantity: 1 }],
  });
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.code, "TRANSFER_REQUIRED");
});

test("UX-003/004/T03 pair quote blocked without exact sizes, passes with them", () => {
  const detail = getProductDetail("royal-engraved-bands-pair");
  assert.ok(detail);
  const variant = detail.variants[0];
  const invalid = createQuoteForLines({
    ownerToken: "deepux_pair_bad",
    items: [{
      productId: detail.product.id, variantId: variant.id, unitId: variant.unitId, quantity: 1,
      options: { sizeHis: "abc", sizeHer: "" },
    }],
  });
  assert.equal(invalid.ok, false);
  if (!invalid.ok) assert.equal(invalid.code, "CUSTOMIZATION_INCOMPLETE");

  const valid = createQuoteForLines({
    ownerToken: "deepux_pair_good",
    items: [{
      productId: detail.product.id, variantId: variant.id, unitId: variant.unitId, quantity: 1,
      options: { sizeHis: "٢٠", sizeHer: 15, engraveHis: "A", engraveHer: "M" },
    }],
  });
  assert.equal(valid.ok, true);
});

test("UX-039/T10 coupon status explicit; invalid leaves total unchanged", () => {
  const item = { productId: "prod_pricing_ring", variantId: "var_pr_17", quantity: 1 };
  const plain = createQuoteForLines({ ownerToken: "deepux_coupon_plain", items: [item], previewOnly: true });
  const invalid = createQuoteForLines({
    ownerToken: "deepux_coupon_bad", items: [item], couponCode: "UX-QA-NOT-A-COUPON", previewOnly: true,
  });
  assert.equal(plain.ok, true);
  assert.equal(invalid.ok, true);
  if (plain.ok && invalid.ok) {
    assert.equal(invalid.couponStatus, "rejected");
    assert.equal(invalid.calculation.payableMinor, plain.calculation.payableMinor);
    assert.equal(invalid.calculation.discountTotalMinor, 0);
  }
  assert.equal(getCouponStatus("WORK10").status, "applied");
  const db = getDb();
  db.prepare(
    "INSERT OR REPLACE INTO promotions (code, title_ar, title_en, scope, discount_type, value, max_discount_minor, active, expires_at) VALUES ('OLD10','x','x','workmanship','percent_bps',1000,NULL,1,?)"
  ).run(new Date(Date.now() - 86400000).toISOString());
  assert.equal(getCouponStatus("OLD10").status, "expired");
});

test("UX-040/T11 uncovered or missing governorate blocks delivery quote", () => {
  const item = { productId: "prod_pricing_ring", variantId: "var_pr_17", quantity: 1 };
  const uncovered = createQuoteForLines({
    ownerToken: "deepux_aswan", items: [item], fulfillmentMethod: "delivery", governorate: "أسوان",
  });
  assert.equal(uncovered.ok, false);
  if (!uncovered.ok) assert.equal(uncovered.code, "DELIVERY_UNAVAILABLE");
  const missing = createQuoteForLines({
    ownerToken: "deepux_nogov", items: [item], fulfillmentMethod: "delivery",
  });
  assert.equal(missing.ok, false);
  if (!missing.ok) assert.equal(missing.code, "DELIVERY_UNAVAILABLE");
});

test("UX-023/025/T14 past Cairo slots unavailable and unbookable", () => {
  const yesterday = getCairoDateString(new Date(Date.now() - 86400000));
  const slots = getBranchSlots("seyouf", yesterday);
  assert.ok(slots.length > 0);
  assert.ok(slots.every((slot) => !slot.available && slot.reason === "past"));
  assert.equal(isSlotInPastCairo(yesterday, "12:00"), true);

  const res = createBookingAtomic({
    ownerToken: "deepux_past", branchId: "seyouf", serviceType: "general_visit",
    slotDate: yesterday, slotTime: "12:00", contactName: "Guest Test",
    contactPhone: "+201012345678", attendees: 1,
  });
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.code, "SLOT_IN_PAST");
});

test("UX-024/026/T15 deposit and try-on require exact product and variant", () => {
  const tomorrow = getCairoDateString(new Date(Date.now() + 86400000));
  for (const serviceType of ["piece_tryon", "deposit_hold"]) {
    const noVariant = createBookingAtomic({
      ownerToken: `deepux_${serviceType}`, branchId: "seyouf", serviceType,
      slotDate: tomorrow, slotTime: "12:00", contactName: "Guest Test",
      contactPhone: "+201012345678", attendees: 1,
      items: [{ productId: "prod_pricing_ring" }],
    });
    assert.equal(noVariant.ok, false);
    if (!noVariant.ok) assert.equal(noVariant.code, "BOOKING_ITEM_REQUIRED");
  }
  const tooMany = createBookingAtomic({
    ownerToken: "deepux_attendees", branchId: "seyouf", serviceType: "general_visit",
    slotDate: tomorrow, slotTime: "12:00", contactName: "Guest Test",
    contactPhone: "+201012345678", attendees: 9,
  });
  assert.equal(tooMany.ok, false);
  if (!tooMany.ok) assert.equal(tooMany.code, "BOOKING_ATTENDEES_INVALID");
});

test("UX-044/T13 quote preview mints no row; idempotency key replays same quote", () => {
  const db = getDb();
  const count = () => (db.prepare("SELECT COUNT(*) as c FROM quotes").get() as { c: number }).c;
  const before = count();
  const preview = createQuoteForLines({
    ownerToken: "deepux_preview",
    items: [{ productId: "prod_pricing_ring", variantId: "var_pr_17", quantity: 1 }],
    previewOnly: true,
  });
  assert.equal(preview.ok, true);
  assert.equal(count(), before);

  const params = {
    ownerToken: "deepux_idem",
    items: [{ productId: "prod_pricing_ring", variantId: "var_pr_17", quantity: 1 }],
    idempotencyKey: "deepux-quote-key-1",
  };
  const first = createQuoteForLines(params);
  const second = createQuoteForLines(params);
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  if (first.ok && second.ok) {
    assert.equal(second.quoteId, first.quoteId);
    assert.equal(second.idempotentReplay, true);
  }
});
