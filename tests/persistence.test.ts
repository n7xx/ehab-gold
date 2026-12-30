import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { loginIdentifierCandidates, normalizeLoginIdentifier } from "../src/lib/login-identifier";
import { fromPgValue, toPgValue } from "../src/lib/pg-value";
import { isBlobProxyImage } from "../src/lib/image-url";

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

test("critical persistence does not rely on timers", () => {
  const src = readFileSync("src/lib/pg-sync.ts", "utf8");
  assert.equal(src.includes("setInterval("), false);
  assert.match(src, /durableMutation/);
  assert.match(src, /await flushToPostgres\(\)/);
});

test("every API mutation route is wrapped in durableMutation", () => {
  const routes = walk("src/app/api").filter((f) => f.endsWith("route.ts"));
  assert.ok(routes.length > 20);
  for (const f of routes) {
    const src = readFileSync(f, "utf8");
    if (/async function (POST|PATCH|PUT|DELETE)_handler/.test(src)) {
      assert.match(src, /durableMutation/, f);
    }
  }
});

test("payment boundaries refresh from Neon and flush is row-level", () => {
  const sync = readFileSync("src/lib/pg-sync.ts", "utf8");
  assert.match(sync, /refreshTablesFromPostgres/);
  assert.match(sync, /PAYMENT_REFRESH_TABLES/);
  assert.match(sync, /_dirty_rows/);
  // The old whole-table delete-and-reinsert flush must not return: it let a
  // stale instance erase rows another instance had just written.
  assert.equal(sync.includes('DELETE FROM "${table}"`'), false);
  for (const f of [
    "src/app/api/payments/paymob/webhook/route.ts",
    "src/app/api/payments/paymob/status/route.ts",
    "src/app/api/payments/paymob/intention/route.ts",
    "src/app/api/payments/paymob/reconcile/route.ts",
    "src/app/api/v1/admin/payments/route.ts",
  ]) {
    assert.match(readFileSync(f, "utf8"), /PAYMENT_REFRESH_TABLES/, f);
  }
});

test("admin login accepts a bare username as well as an email", () => {
  assert.equal(normalizeLoginIdentifier("  EhabGold_Admin "), "ehabgold_admin");
  assert.deepEqual(loginIdentifierCandidates("ehabgold_admin"), [
    "ehabgold_admin",
    "ehabgold_admin@ehabgold.local",
  ]);
  assert.deepEqual(loginIdentifierCandidates("Owner@Example.com"), ["owner@example.com"]);
  const adminPage = readFileSync("src/app/admin/page.tsx", "utf8");
  assert.match(adminPage, /اسم المستخدم أو البريد الإلكتروني/);
  assert.match(adminPage, /id="admin-identifier"[^>]*type="text"/);
  assert.equal(adminPage.includes('id="admin-email"'), false);
  const loginRoute = readFileSync("src/app/api/v1/auth/login/route.ts", "utf8");
  assert.match(loginRoute, /identifier/);
  assert.match(loginRoute, /role <> 'customer'/);
});

test("T34 admin catalog gaps: CRUD, variants, inventory, settings, blob, storefront refresh", () => {
  const products = readFileSync("src/app/api/v1/admin/products/route.ts", "utf8");
  assert.match(products, /search_tokens/);
  assert.match(products, /workmanshipEgpPerGram/);
  assert.match(products, /DELETE_handler/);
  assert.match(products, /CATALOG_REFRESH_TABLES/);
  const variants = readFileSync("src/app/api/v1/admin/variants/route.ts", "utf8");
  assert.match(variants, /availableQuantity/);
  assert.match(variants, /VARIANT_CREATED/);
  const inventory = readFileSync("src/app/api/v1/admin/inventory/route.ts", "utf8");
  assert.match(inventory, /INVENTORY_UPDATED/);
  assert.match(inventory, /UNIT_SOLD/);
  const settings = readFileSync("src/app/api/v1/admin/settings/route.ts", "utf8");
  assert.match(settings, /SITE_SETTINGS/);
  assert.equal(settings.includes("PAYMOB_SECRET"), false);
  const upload = readFileSync("src/app/api/v1/admin/upload/route.ts", "utf8");
  assert.match(upload, /access/);
  assert.match(upload, /\/api\/v1\/images/);
  const images = readFileSync("src/app/api/v1/images/route.ts", "utf8");
  assert.match(images, /private\.blob\.vercel-storage\.com/);
  const sync = readFileSync("src/lib/pg-sync.ts", "utf8");
  assert.match(sync, /refreshCatalogTables/);
  for (const f of [
    "src/app/[market]/[locale]/shop/page.tsx",
    "src/app/[market]/[locale]/search/page.tsx",
    "src/app/[market]/[locale]/products/[slug]/page.tsx",
  ]) {
    assert.match(readFileSync(f, "utf8"), /await refreshCatalogTables\(\)/, f);
  }
  const admin = readFileSync("src/app/admin/page.tsx", "utf8");
  for (const label of ["تعديل المنتج والمصنعية", "إضافة متغير", "حفظ المخزون", "رفع صورة", "إعدادات الموقع"]) {
    assert.ok(admin.includes(label), label);
  }
});

test("JSONB text settings survive Neon load as JSON text", () => {
  // pg returns a JSONB string as a bare JS string. SQLite settings store
  // JSON text, so loading must re-quote it or announcement_ar/en vanish
  // after reload while numeric settings appear to work.
  assert.equal(fromPgValue("إعلان تجريبي", "jsonb"), JSON.stringify("إعلان تجريبي"));
  assert.equal(fromPgValue(301, "jsonb"), "301");
  assert.equal(fromPgValue({ ok: true }, "jsonb"), JSON.stringify({ ok: true }));
  assert.equal(toPgValue(JSON.stringify("إعلان"), "jsonb"), JSON.stringify("إعلان"));
  const store = readFileSync("src/lib/store-service.ts", "utf8");
  assert.match(store, /bare text value/);
});

test("Blob upload uses official SDK private access, not manual access header", () => {
  const upload = readFileSync("src/app/api/v1/admin/upload/route.ts", "utf8");
  assert.match(upload, /from "@vercel\/blob"/);
  assert.match(upload, /access: "private"/);
  assert.equal(upload.includes("blob.vercel-storage.com/?pathname="), false);
  const images = readFileSync("src/app/api/v1/images/route.ts", "utf8");
  assert.match(images, /from "@vercel\/blob"/);
  assert.match(images, /access: isPrivate \? "private" : "public"/);
});

test("Blob proxy product images bypass Next optimizer", () => {
  assert.equal(isBlobProxyImage("/api/v1/images?u=https%3A%2F%2Fx.private.blob.vercel-storage.com%2Fa.jpg"), true);
  assert.equal(isBlobProxyImage("/images/ring-solitaire.jpg"), false);
  assert.equal(isBlobProxyImage("https://example.com/a.jpg"), false);
  const wrapper = readFileSync("src/components/ProductImage.tsx", "utf8");
  assert.match(wrapper, /unoptimized=\{props\.unoptimized \?\? isBlobProxyImage\(props\.src\)\}/);
  for (const f of [
    "src/components/ProductCard.tsx",
    "src/components/ProductDetailClient.tsx",
    "src/components/QuickView.tsx",
    "src/components/CartDrawer.tsx",
  ]) {
    assert.match(readFileSync(f, "utf8"), /ProductImage as Image/, f);
  }
});

test("client presentation mode hides internal test artifacts from public surfaces", async () => {
  const { cleanPublicAnnouncement, isInternalTestProduct, PRESENTATION_NOTICE_AR } = await import("../src/lib/presentation");
  assert.equal(PRESENTATION_NOTICE_AR, "نسخة عرض تجريبية — لا يتم تحصيل مدفوعات حقيقية");
  assert.equal(cleanPublicAnnouncement("TEST T34 إعلان تجريبي"), "");
  assert.equal(cleanPublicAnnouncement("تشكيلة جديدة في فرع السيوف"), "تشكيلة جديدة في فرع السيوف");
  assert.equal(isInternalTestProduct({ slug: "test-t34-product", name_en: "TEST T34" }), true);
  assert.equal(isInternalTestProduct({ slug: "gold-ring", name_en: "Gold Ring" }), false);
  const shell = readFileSync("src/components/SiteShell.tsx", "utf8");
  assert.match(shell, /نسخة عرض تجريبية — لا يتم تحصيل مدفوعات حقيقية/);
  assert.equal(shell.includes('href="/admin"'), false);
  assert.equal(shell.includes("معاينة السعودية"), false);
  const header = readFileSync("src/components/HeaderIslands.tsx", "utf8");
  assert.equal(header.includes("switchMarket"), false);
  const store = readFileSync("src/lib/store-service.ts", "utf8");
  assert.match(store, /lower\(p\.slug\) NOT LIKE 'test-%'/);
  assert.match(store, /isInternalTestProduct\(prod\)/);
});

test("jewelry mega menu is not clipped by nav overflow", () => {
  const css = readFileSync("src/app/globals.css", "utf8");
  // overflow-x:auto on .primary-nav-list also clips overflow-y, hiding the
  // absolutely positioned mega panel even though the button toggles.
  assert.match(css, /\.primary-nav-list \{ overflow: visible; \}/);
  assert.match(css, /\.mega-nav-trigger \{ min-height: 44px; touch-action: manipulation; \}/);
  const header = readFileSync("src/components/HeaderIslands.tsx", "utf8");
  assert.match(header, /aria-haspopup="true" aria-controls=\{menuId\}/);
  assert.match(header, /document\.addEventListener\("pointerdown", onPointerDown\)/);
  assert.match(header, /e\.key === "Escape"/);
  assert.match(header, /className="mega-menu-li"/);
});

test("Egypt-only market and durable live gold rate refresh", async () => {
  const { MARKETS, getMarket, formatMoney } = await import("../src/lib/format");
  assert.deepEqual(Object.keys(MARKETS), ["eg"]);
  assert.equal(getMarket("eg").currency, "EGP");
  assert.equal(getMarket("eg").timezone, "Africa/Cairo");
  assert.match(formatMoney(555500, "en"), /EGP/);

  const {
    shouldRefreshRate,
    refreshThrottledByMeta,
    rateNumbersDisplayable,
    rateProvidesOunce,
  } = await import("../src/lib/gold-rate");
  const now = Date.now();
  const iso = (msAgo: number) => new Date(now - msAgo).toISOString();
  assert.equal(shouldRefreshRate({ source_name: "demo-placeholder", status: "demo", recorded_at: iso(0) }, null, now), true);
  assert.equal(shouldRefreshRate({ source_name: "gramaty", status: "stale", recorded_at: iso(3600_000) }, null, now), true);
  assert.equal(shouldRefreshRate({ source_name: "gramaty", status: "live", recorded_at: iso(60_000) }, { checkedAt: iso(60_000) }, now), false);
  assert.equal(shouldRefreshRate({ source_name: "gramaty", status: "live", recorded_at: iso(10 * 60_000) }, { checkedAt: iso(10 * 60_000) }, now), true);
  assert.equal(shouldRefreshRate({ source_name: "manual-admin", status: "live", recorded_at: iso(10 * 60_000) }, null, now), false);
  assert.equal(shouldRefreshRate({ source_name: "gramaty", status: "paused", recorded_at: iso(3600_000) }, null, now), false);
  assert.equal(shouldRefreshRate({ source_name: "sandbox-fixture", status: "live", recorded_at: iso(3600_000) }, null, now), false);
  assert.equal(refreshThrottledByMeta({ fetchedAt: iso(10_000) }, now), true);
  assert.equal(refreshThrottledByMeta({ fetchedAt: iso(120_000) }, now), false);
  assert.equal(rateNumbersDisplayable({ source_name: "demo-placeholder", status: "demo", recorded_at: iso(0) }), false);
  assert.equal(rateNumbersDisplayable({ source_name: "gramaty", status: "stale", recorded_at: iso(3600_000) }), true);
  assert.equal(rateProvidesOunce("gramaty"), false);

  const layout = readFileSync("src/app/[market]/[locale]/layout.tsx", "utf8");
  assert.match(layout, /new Set\(\["eg"\]\)/);
  for (const f of [
    "src/lib/format.ts",
    "src/lib/store-service.ts",
    "src/lib/pricing.ts",
    "src/components/SiteShell.tsx",
    "src/app/[market]/[locale]/prices/page.tsx",
    "src/app/[market]/[locale]/page.tsx",
  ]) {
    const src = readFileSync(f, "utf8");
    assert.equal(/Saudi|SAR|Asia\/Riyadh|\+966|rateMultiplier/.test(src), false, f);
  }
  const refresh = readFileSync("src/services/gold/price-refresh.ts", "utf8");
  assert.match(refresh, /ensurePostgresLoaded/);
  assert.match(refresh, /refreshTablesFromPostgres\(RATE_REFRESH_TABLES\)/);
  assert.match(refresh, /await flushToPostgres\(\)/);
  assert.match(refresh, /shouldRefreshRate/);
  const sync = readFileSync("src/lib/pg-sync.ts", "utf8");
  assert.match(sync, /localRealRates/);
  assert.match(sync, /getFreshRateSnapshot/);
  const prices = readFileSync("src/app/[market]/[locale]/prices/page.tsx", "utf8");
  assert.match(prices, /rateProvidesOunce/);
  assert.match(prices, /history\.length === 0/);
  assert.match(prices, /GOLD_MARKET_HOURS/);
  const seed = readFileSync("src/lib/seed.ts", "utf8");
  assert.equal(seed.includes("rate_hist_"), false);
});
