/**
 * Deep UX remaining gaps: UX-013/014/018/020/021/031/038, dynamic
 * category counts, compare variant identity, bridal pair sizes,
 * multi-tab conflicts, size-guide return.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { runSeed } from "../src/lib/seed";
import { getDb, newId, nowIso } from "../src/lib/db";
import { getProductDetail, getShareView, queryCatalog } from "../src/lib/store-service";
import {
  buildSharePreview,
  multiTabConflict,
  normalizeShareExpiryDays,
  parseAlertThresholdMinor,
  parseCompareEntries,
  safeProductReturnTo,
  splitPdpAlternatives,
  validatePairCustomization,
} from "../src/lib/ux-integrity";
import { validateAlertContact } from "../src/lib/ux-forms";

test.before(() => {
  runSeed({ forceReset: true });
});

test("UX-014 alternatives: same category/size/cap first, complements separate", () => {
  const ref = { productId: "p0", categorySlug: "rings", sizeValue: 17, karat: 18, priceMinor: 3_000_000 };
  const pool = [
    { id: "coin", categorySlug: "coins", sizeValue: null, karat: 21, priceMinor: 2_000_000, availabilityState: "in_stock" },
    { id: "bangle", categorySlug: "bangles", sizeValue: null, karat: 18, priceMinor: 2_500_000, availabilityState: "in_stock" },
    { id: "ring17over", categorySlug: "rings", sizeValue: 17, karat: 18, priceMinor: 3_500_000, availabilityState: "in_stock" },
    { id: "ring18", categorySlug: "rings", sizeValue: 18, karat: 18, priceMinor: 2_900_000, availabilityState: "in_stock" },
    { id: "ring17", categorySlug: "rings", sizeValue: 17, karat: 18, priceMinor: 2_999_600, availabilityState: "in_stock" },
    { id: "earring", categorySlug: "earrings", sizeValue: null, karat: 18, priceMinor: 1_000_000, availabilityState: "in_stock" },
    { id: "ring17out", categorySlug: "rings", sizeValue: 17, karat: 18, priceMinor: 2_000_000, availabilityState: "out_of_stock" },
  ];
  const { alternatives, complements } = splitPdpAlternatives(pool, ref);
  assert.deepEqual(alternatives.map((a) => a.id), ["ring17", "ring17over", "ring18"]);
  assert.deepEqual(alternatives.map((a) => a.match), ["exact", "same_size_over_cap", "same_category"]);
  assert.ok(complements.every((c) => c.categorySlug !== "rings" && c.match === "complement"));
  assert.equal(complements.some((c) => c.id === "coin"), false);
});

test("UX-014 PDP data: alternatives are same category, priced as exact size variant", () => {
  const detail = getProductDetail("solitaire-classic-sample");
  assert.ok(detail);
  const s17 = detail.variants.find((v) => v.sku === "EG-RNG-001-S17");
  assert.ok(s17);
  const exact = getProductDetail("solitaire-classic-sample", "eg", s17.id);
  assert.ok(exact);
  assert.equal(exact.alternativesRefVariantId, s17.id);
  for (const alt of exact.alternatives) {
    assert.equal(alt.categorySlug, "rings");
    if (alt.match === "exact") {
      assert.equal(alt.sizeValue, 17);
      assert.ok(alt.priceMinor <= s17.priceMinor);
    }
    if (alt.match === "same_size_over_cap") assert.ok(alt.priceMinor > s17.priceMinor);
  }
  for (const comp of exact.complements) assert.notEqual(comp.categorySlug, "rings");
});

test("dynamic category counts follow search/filters, zero stays zero", () => {
  const all = queryCatalog({ limit: 5 });
  const totalCounted = Object.values(all.categoryCounts).reduce((a, b) => a + b, 0);
  assert.ok(totalCounted > 50, `expected catalog-wide counts, got ${totalCounted}`);
  assert.ok((all.categoryCounts.rings ?? 0) > 0);

  const none = queryCatalog({ q: "zzz-no-such-piece-zzz", limit: 5 });
  assert.equal(none.total, 0);
  assert.equal(Object.values(none.categoryCounts).reduce((a, b) => a + b, 0), 0);

  const capped = queryCatalog({ maxPriceMinor: 100_00, limit: 5 });
  assert.equal(capped.total, 0);
  assert.equal(Object.values(capped.categoryCounts).reduce((a, b) => a + b, 0), 0);

  const ringsOnly = queryCatalog({ category: "rings", limit: 5 });
  assert.ok(ringsOnly.items.every((i) => i.categorySlug === "rings"));
  // Facet counts still describe other categories under the same filters.
  assert.ok((ringsOnly.categoryCounts.bands ?? 0) > 0);
});

test("compare identity: variant travels, legacy ids still parse, cap 4", () => {
  const entries = parseCompareEntries([
    "legacy-id",
    { productId: "p2", variantId: "var_pr_18", variantLabelAr: "مقاس 18", variantLabelEn: "Size 18" },
    { productId: "p2", variantId: "dup" },
    { productId: "p3" },
    { productId: "p4" },
    { productId: "p5" },
    42,
    null,
  ]);
  assert.equal(entries.length, 4);
  assert.deepEqual(entries[0], { productId: "legacy-id" });
  assert.equal(entries[1].variantId, "var_pr_18");
  assert.equal(parseCompareEntries("junk").length, 0);
});

test("UX-076 multi-tab conflict message only on material change", () => {
  assert.equal(multiTabConflict("wishlist", "[1]", "[1]"), null);
  const cart = multiTabConflict("cart", null, '{"at":1}');
  assert.ok(cart && cart.messageAr.includes("السلة") && cart.messageEn.includes("bag"));
  const wl = multiTabConflict("wishlist", "[]", "[{}]");
  assert.ok(wl && wl.messageAr.includes("المفضلة"));
});

test("UX-031 share preview strips price/budget from payload, expiry normalized", () => {
  const items = [
    { productId: "a", nameAr: "خاتم", nameEn: "Ring", imageUrl: "/images/cat-rings.jpg", karat: 18, priceMinor: 123_00 },
  ];
  const hidden = buildSharePreview(items, { hidePrices: true, budgetMinor: 100_000_00, allowVoting: false, expiresInDays: 99 });
  assert.equal("priceMinor" in hidden.items[0], false);
  assert.equal("budgetMinor" in hidden, false);
  assert.equal(hidden.allowVoting, false);
  assert.equal(hidden.expiresInDays, 7);
  const shown = buildSharePreview(items, { hidePrices: false, budgetMinor: 100_000_00, allowVoting: true, expiresInDays: 30 });
  assert.equal(shown.items[0].priceMinor, 123_00);
  assert.equal(shown.budgetMinor, 100_000_00);
  assert.equal(normalizeShareExpiryDays(1), 1);
  assert.equal(normalizeShareExpiryDays("x"), 7);
});

test("UX-031 share view payload omits prices/budget when hidden, exact variant when shown", () => {
  const db = getDb();
  const detail = getProductDetail("solitaire-classic-sample");
  assert.ok(detail);
  const variant = detail.variants.find((v) => v.sku === "EG-RNG-001-S18") ?? detail.variants[0];
  const setId = newId("bset");
  const now = nowIso();
  db.prepare(
    "INSERT INTO bridal_sets (id, owner_token, user_id, title, budget_minor, taste_tag, items_json, created_at, updated_at) VALUES (?, 'owner_test', NULL, 'Test', 10000000, 'classic', ?, ?, ?)"
  ).run(setId, JSON.stringify([{
    productId: detail.product.id, variantId: variant.id, slug: detail.product.slug,
    nameAr: detail.product.nameAr, nameEn: detail.product.nameEn,
    imageUrl: detail.product.imageUrl, karat: 18, categorySlug: "rings",
  }]), now, now);
  const mkToken = (hide: number, voting: number, days: number) => {
    const token = newId("shr");
    db.prepare(
      "INSERT INTO share_tokens (token, resource_type, resource_id, owner_token, hide_prices, allow_voting, revoked, expires_at, created_at) VALUES (?, 'bridal_set', ?, 'owner_test', ?, ?, 0, ?, ?)"
    ).run(token, setId, hide, voting, new Date(Date.now() + days * 86400000).toISOString(), now);
    return token;
  };
  const hidden = getShareView(mkToken(1, 0, 1));
  assert.equal(hidden.status, "ok");
  if (hidden.status === "ok") {
    assert.equal(hidden.allowVoting, false);
    assert.equal("budgetMinor" in hidden, false);
    assert.equal("priceMinor" in hidden.items[0], false);
  }
  const shown = getShareView(mkToken(0, 1, 30));
  assert.equal(shown.status, "ok");
  if (shown.status === "ok") {
    assert.equal(shown.budgetMinor, 10000000);
    const shownPrice=(shown.items[0] as { priceMinor?: number | null }).priceMinor; assert.equal(typeof shownPrice, "number"); assert.ok((shownPrice ?? 0) > 0);
  }
});

test("UX-038 threshold parsing: Arabic/thousands ok, junk/zero/negative rejected", () => {
  assert.equal(parseAlertThresholdMinor("٣٠٠٠٠"), 3_000_000);
  assert.equal(parseAlertThresholdMinor("30,000.50"), 3_000_050);
  assert.equal(parseAlertThresholdMinor("abc"), null);
  assert.equal(parseAlertThresholdMinor("0"), null);
  assert.equal(parseAlertThresholdMinor("-500"), null);
  assert.equal(parseAlertThresholdMinor(""), null);
  assert.equal(parseAlertThresholdMinor("10.999"), null);
});

test("UX-021 alert contact must match channel", () => {
  assert.deepEqual(validateAlertContact("whatsapp", "٠١٠١٢٣٤٥٦٧٨"), { ok: true, normalized: "+201012345678" });
  assert.equal(validateAlertContact("whatsapp", "name@example.com").ok, false);
  assert.deepEqual(validateAlertContact("email", "Name@Example.com"), { ok: true, normalized: "name@example.com" });
  assert.equal(validateAlertContact("email", "01012345678").ok, false);
});

test("bridal pair sizes required before bulk add, Arabic digits accepted", () => {
  assert.equal(validatePairCustomization({ sizeHis: "", sizeHer: "" }).ok, false);
  assert.equal(validatePairCustomization({ sizeHis: "٢٠", sizeHer: "" }).ok, false);
  const good = validatePairCustomization({ sizeHis: "٢٠", sizeHer: "15.5", engraveHis: "A", engraveHer: "M" });
  assert.equal(good.ok, true);
});

test("UX-020/079 size-guide return keeps exact variant, rejects open redirect", () => {
  const ok = safeProductReturnTo("/eg/ar/products/ring?variantId=var_pr_18&sizeHis=20", "/eg/ar");
  assert.equal(ok, "/eg/ar/products/ring?variantId=var_pr_18&sizeHis=20");
  assert.equal(safeProductReturnTo("https://evil.example/eg/ar/products/ring", "/eg/ar"), null);
  assert.equal(safeProductReturnTo("//evil.example/products/ring", "/eg/ar"), null);
  assert.equal(safeProductReturnTo("/eg/en/products/ring?variantId=x", "/eg/ar"), null);
  assert.equal(safeProductReturnTo(null, "/eg/ar"), null);
});
