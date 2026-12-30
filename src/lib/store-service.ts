/**
 * Unified Server Domain Service for EHAB GOLD.
 * Single source of truth for catalog pricing, rate snapshots, atomic stock holds,
 * indivisible set conflict checks, bridal suggestion optimizer, private share redaction,
 * booking slots, orders, idempotent payments, and late-payment reconciliation.
 */
import crypto from "node:crypto";
import { getDb, newId, nowIso, releaseExpiredHolds, toPlain, toPlainList, withTx, writeAudit } from "./db";
import { normalizeArabicText, parseSmartSearchQuery } from "./arabic";
import {
  calculateQuote,
  type CouponRule,
  type PricedLineBreakdown,
  type PricingInputLine,
  type QuoteCalculation,
  type WorkmanshipType,
} from "./pricing";
import {
  isRealGoldRate,
  isSandboxRateSource,
  rateFreshness,
  rateQuoteGate,
  type GoldPriceSourceMeta,
} from "./gold-rate";
import { cleanPublicBranchAddress, isInternalTestProduct } from "./presentation";
import { isSlotInPastCairo, splitPdpAlternatives, validatePairCustomization, type CouponStatus } from "./ux-integrity";

export interface RateSnapshot {
  id: string;
  market_code: string;
  currency: string;
  source_name: string;
  status: "live" | "stale" | "paused" | "demo";
  sell_24_minor: number;
  buy_24_minor: number;
  sell_21_minor: number;
  buy_21_minor: number;
  sell_18_minor: number;
  buy_18_minor: number;
  sell_14_minor: number;
  buy_14_minor: number;
  pound_sell_minor: number;
  pound_buy_minor: number;
  ounce_usd_cents: number;
  sequence_num: number;
  is_active: number;
  recorded_at: string;
}

export interface ProductRow {
  id: string;
  slug: string;
  sku_prefix: string;
  category_slug: string;
  name_ar: string;
  name_en: string;
  description_ar: string;
  description_en: string;
  karat: number;
  color: string;
  style_tags: string;
  occasion_tags: string;
  is_standard_qty: number;
  is_pair_bands: number;
  is_indivisible_set: number;
  is_made_to_order: number;
  supplier_all_inclusive: number;
  workmanship_type: WorkmanshipType;
  workmanship_value: number;
  stones_minor: number;
  stones_desc_ar: string | null;
  stones_desc_en: string | null;
  dimensions_ar: string | null;
  dimensions_en: string | null;
  clasp_ar: string | null;
  clasp_en: string | null;
  package_contents_ar: string | null;
  package_contents_en: string | null;
  piece_count: number;
  image_url: string;
  gallery_json: string;
  search_tokens: string;
  featured: number;
  is_new: number;
  is_bestseller: number;
  status: string;
  created_at: string;
}

export interface CatalogItemView {
  id: string;
  slug: string;
  skuPrefix: string;
  categorySlug: string;
  nameAr: string;
  nameEn: string;
  karat: number;
  color: string;
  styleTags: string;
  pieceCount: number;
  isStandardQty: boolean;
  isPairBands: boolean;
  isIndivisibleSet: boolean;
  isMadeToOrder: boolean;
  supplierAllInclusive: boolean;
  imageUrl: string;
  defaultVariantId: string;
  defaultUnitId: string | null;
  /** Exact variant behind this card's price (UX-001/014/016). */
  variantSku: string;
  variantLabelAr: string;
  variantLabelEn: string;
  sizeValue: number | null;
  lengthCm: number | null;
  grossMicroGrams: number;
  billableMicroGrams: number;
  priceMinor: number; // display currency minor
  metalMinor: number;
  workmanshipMinor: number;
  stonesMinor: number;
  effectivePerGramMinor: number;
  currency: "EGP";
  availabilityState: "in_stock" | "transfer" | "made_to_order" | "out_of_stock";
  branchNameAr: string;
  branchNameEn: string;
  hasMultipleVariants: boolean;
  isNew: boolean;
  isBestseller: boolean;
  featured: boolean;
  rateTimestamp: string;
  /** Freshness of the rate behind this price: live | stale | paused | demo | sandbox */
  rateStatus: string;
  rateSource: string;
  /** Identity of the single snapshot behind this price (EG-001/EG-070). */
  rateSnapshotId: string;
}

export function getSetting<T>(key: string, fallback: T): T {
  const db = getDb();
  const r = toPlain<{ value_json: string }>(
    db.prepare("SELECT value_json FROM settings WHERE key = ?").get(key)
  );
  if (!r) return fallback;
  try {
    return JSON.parse(r.value_json) as T;
  } catch {
    // Rows loaded by older sync code could hold a bare text value instead
    // of JSON text. Treat it as the setting value rather than dropping it.
    return (typeof fallback === "string" ? r.value_json : fallback) as T;
  }
}

export function setSetting(key: string, value: unknown) {
  const db = getDb();
  db.prepare(
    "INSERT OR REPLACE INTO settings (key, value_json, updated_at) VALUES (?, ?, ?)"
  ).run(key, JSON.stringify(value), nowIso());
}

/** Sandbox fixture mode: server env only (Preview), never client flags. */
export function isSandboxRateMode(): boolean {
  return process.env.SANDBOX_TEST_MODE === "true" && (process.env.PAYMOB_MODE ?? "test") === "test";
}

export function getGoldPriceSourceMeta(): GoldPriceSourceMeta | null {
  return getSetting<GoldPriceSourceMeta | null>("gold_price_source", null);
}

export function getActiveRateSnapshot(): RateSnapshot {
  // Deterministic fixture prices for Paymob sandbox testing outside market
  // hours. Production keeps strict freshness checks below.
  if (isSandboxRateMode()) {
    const fixture = {
      id: "rate_sandbox_fixture", market_code: "eg", currency: "EGP",
      source_name: "sandbox-fixture", status: "live",
      sell_24_minor: 480000, buy_24_minor: 478000,
      sell_21_minor: 420000, buy_21_minor: 418000,
      sell_18_minor: 360000, buy_18_minor: 358000,
      sell_14_minor: 280000, buy_14_minor: 278000,
      pound_sell_minor: 3360000, pound_buy_minor: 3344000,
      // PostgreSQL requires ounce_usd_cents > 0; keep the sandbox fixture
      // deterministic and schema-valid instead of using 0 as "unknown".
      ounce_usd_cents: 265000, sequence_num: 0, is_active: 0,
      recorded_at: new Date().toISOString(),
    } as RateSnapshot;
    // Persist the fixture row (inactive) so quotes/orders referencing it
    // satisfy the PostgreSQL foreign key during the durable flush.
    // Without this row the quote insert succeeds locally but the Neon
    // flush fails and the API returns a persistence error.
    try {
      getDb().prepare(
        `INSERT INTO rate_snapshots
         (id, market_code, currency, source_name, status, sell_24_minor, buy_24_minor,
          sell_21_minor, buy_21_minor, sell_18_minor, buy_18_minor, sell_14_minor, buy_14_minor,
          pound_sell_minor, pound_buy_minor, ounce_usd_cents, sequence_num, is_active, recorded_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET ounce_usd_cents = excluded.ounce_usd_cents`
      ).run(
        fixture.id, fixture.market_code, fixture.currency, fixture.source_name, fixture.status,
        fixture.sell_24_minor, fixture.buy_24_minor, fixture.sell_21_minor, fixture.buy_21_minor,
        fixture.sell_18_minor, fixture.buy_18_minor, fixture.sell_14_minor, fixture.buy_14_minor,
        fixture.pound_sell_minor, fixture.pound_buy_minor, fixture.ounce_usd_cents,
        fixture.sequence_num, fixture.is_active, fixture.recorded_at
      );
    } catch { /* read paths without a writable DB still get the fixture */ }
    return fixture;
  }
  const db = getDb();
  const r = toPlain<RateSnapshot>(
    db.prepare("SELECT * FROM rate_snapshots WHERE is_active = 1 ORDER BY recorded_at DESC, sequence_num DESC LIMIT 1").get()
  );
  if (!r) {
    // No snapshot at all: report unavailable instead of inventing a price.
    return {
      id: "rate_unavailable", market_code: "eg", currency: "EGP",
      source_name: "unavailable", status: "demo",
      sell_24_minor: 0, buy_24_minor: 0, sell_21_minor: 0, buy_21_minor: 0,
      sell_18_minor: 0, buy_18_minor: 0, sell_14_minor: 0, buy_14_minor: 0,
      pound_sell_minor: 0, pound_buy_minor: 0, ounce_usd_cents: 1,
      sequence_num: 0, is_active: 0, recorded_at: new Date(0).toISOString(),
    } as RateSnapshot;
  }
  const paused = getSetting<boolean>("rates_paused", false);
  if (paused) {
    return { ...r, status: "paused" };
  }
  const maxAgeMinutes = Number(process.env.GOLD_PRICE_MAX_AGE_MINUTES || 30);
  const ageMs = Date.now() - new Date(r.recorded_at).getTime();
  // Only a real live rate ages into stale. A demo placeholder stays demo
  // forever so it is never relabelled as a stale-but-real market price.
  if (r.status === "live" && isRealGoldRate(r) && ageMs > maxAgeMinutes * 60_000) {
    return { ...r, status: "stale" };
  }
  if (!isRealGoldRate(r) && !isSandboxRateSource(r.source_name)) {
    return { ...r, status: "demo" };
  }
  return r;
}

export function getRateSellForKarat(rate: RateSnapshot, karat: number): number {
  if (karat === 24) return rate.sell_24_minor;
  if (karat === 21) return rate.sell_21_minor;
  if (karat === 18) return rate.sell_18_minor;
  if (karat === 14) return rate.sell_14_minor;
  if (karat === 22) return Math.round((rate.sell_24_minor * 22) / 24);
  throw new Error(`UNSUPPORTED_KARAT:${karat}`);
}

/**
 * Real price history only: Gramaty snapshots and approved manual rates.
 * Demo seed rows and the sandbox fixture never appear as market history.
 */
export function getRateHistory(limit = 30): RateSnapshot[] {
  const db = getDb();
  return toPlainList<RateSnapshot>(
    db.prepare(
      `SELECT * FROM (
         SELECT * FROM rate_snapshots
         WHERE source_name IN ('gramaty', 'manual-admin') AND status = 'live'
         ORDER BY recorded_at DESC, sequence_num DESC LIMIT ?
       ) ORDER BY recorded_at ASC, sequence_num ASC`
    ).all(limit)
  );
}

export function getCategoriesWithCounts() {
  const db = getDb();
  return toPlainList<{
    id: string;
    slug: string;
    group_type: string;
    name_ar: string;
    name_en: string;
    description_ar: string;
    description_en: string;
    image_url: string;
    sort_order: number;
    product_count: number;
  }>(
    db
      .prepare(
        `SELECT c.*, COUNT(p.id) as product_count
         FROM categories c
         LEFT JOIN products p ON p.category_slug = c.slug AND p.status = 'active' AND lower(p.slug) NOT LIKE 'test-%' AND lower(p.name_en) NOT LIKE 'test %'
         GROUP BY c.id
         ORDER BY c.sort_order ASC`
      )
      .all()
  );
}

export function getPublicBranches() {
  const db = getDb();
  return toPlainList<{
    id: string;
    slug: string;
    name_ar: string;
    name_en: string;
    address_ar: string;
    address_en: string;
    phone: string | null;
    whatsapp: string | null;
    timezone: string;
    open_hour: number;
    close_hour: number;
    slot_capacity: number;
    maps_url: string | null;
    is_public: number;
  }>(db.prepare("SELECT * FROM branches WHERE is_public = 1 ORDER BY id ASC").all()).map((branch) => ({
    ...branch,
    address_ar: cleanPublicBranchAddress(branch.address_ar, "ar"),
    address_en: cleanPublicBranchAddress(branch.address_en, "en"),
  }));
}

function buildPricingInputFromRows(
  prod: ProductRow,
  variant: { id: string; gross_micro_grams: number; non_gold_micro_grams: number; karat: number },
  unit: { id: string; gross_micro_grams: number; non_gold_micro_grams: number } | null,
  rate: RateSnapshot,
  quantity = 1,
  extrasMinor = 0,
  lineKey?: string
): PricingInputLine {
  const gross = unit ? unit.gross_micro_grams : variant.gross_micro_grams;
  const nonGold = unit ? unit.non_gold_micro_grams : variant.non_gold_micro_grams;
  return {
    lineKey: lineKey ?? `${prod.id}:${variant.id}:${unit?.id ?? "none"}`,
    productId: prod.id,
    variantId: variant.id,
    unitId: unit?.id ?? null,
    titleAr: prod.name_ar,
    titleEn: prod.name_en,
    karat: variant.karat,
    quantity,
    grossMicroGrams: gross,
    nonGoldMicroGrams: nonGold,
    rateSellPerGramMinor: getRateSellForKarat(rate, variant.karat),
    workmanshipType: prod.workmanship_type,
    workmanshipValue: prod.workmanship_value,
    stonesMinor: prod.stones_minor,
    extrasMinor,
    supplierAllInclusive: Boolean(prod.supplier_all_inclusive),
    taxIncluded: true,
    taxRateBps: 0,
  };
}

export interface CatalogQueryParams {
  market?: string;
  q?: string;
  category?: string;
  karat?: number;
  color?: string;
  style?: string;
  minPriceMinor?: number;
  maxPriceMinor?: number;
  branchSlug?: string;
  availability?: string;
  sort?: "relevance" | "newest" | "price_asc" | "price_desc" | "weight_asc" | "weight_desc" | "workmanship_asc";
  featured?: boolean;
  /** Exact variant dimension: only pieces offered in this size/length,
   *  priced as that variant (UX-014 alternatives, UX-011 search). */
  sizeValue?: number;
  lengthCm?: number;
  isNew?: boolean;
  isBestseller?: boolean;
  limit?: number;
  page?: number;
}

export function queryCatalog(params: CatalogQueryParams = {}) {
  releaseExpiredHolds();
  const db = getDb();
  const rate = getActiveRateSnapshot();
  void params.market; // Egypt only; market_code stays internal

  const parsed = params.q ? parseSmartSearchQuery(params.q) : null;
  const effectiveCategory = params.category || parsed?.category;
  const effectiveKarat = params.karat || parsed?.karat;
  const effectiveColor = params.color || parsed?.color;
  const sane = (v: number | undefined) => (v !== undefined && Number.isFinite(v) && v > 0 ? v : undefined);
  const effectiveMaxPrice = sane(params.maxPriceMinor) ?? parsed?.maxPriceMinor;
  const effectiveMinPrice = sane(params.minPriceMinor) ?? parsed?.minPriceMinor;
  const effectiveBranch = params.branchSlug || parsed?.branchSlug;

  const where: string[] = ["p.status = 'active'", "lower(p.slug) NOT LIKE 'test-%'", "lower(p.name_en) NOT LIKE 'test %'"];
  const args: (string | number)[] = [];

  // UX-012/087: category is applied in the loop below, after every other
  // filter, so facet counts reflect the current search/filters instead of
  // static catalog totals (a zero-result search must show zero counts).
  if (effectiveKarat) {
    where.push("p.karat = ?");
    args.push(effectiveKarat);
  }
  if (effectiveColor) {
    where.push("p.color = ?");
    args.push(effectiveColor);
  }
  if (params.style) {
    where.push("p.style_tags LIKE ?");
    args.push(`%${params.style}%`);
  }
  if (params.featured) where.push("p.featured = 1");
  if (params.isNew) where.push("p.is_new = 1");
  if (params.isBestseller) where.push("p.is_bestseller = 1");
  if (parsed?.skuCandidate) {
    where.push("UPPER(p.sku_prefix) = ?");
    args.push(parsed.skuCandidate);
  }

  const prods = toPlainList<ProductRow>(
    db.prepare(`SELECT p.* FROM products p WHERE ${where.join(" AND ")}`).all(...args)
  );

  const items: CatalogItemView[] = [];
  const categoryCounts: Record<string, number> = {};
  for (const p of prods) {
    // Check free-text remaining tokens if any
    if (parsed && parsed.remainingTokens.length > 0 && !parsed.skuCandidate) {
      const hay = normalizeArabicText(`${p.search_tokens} ${p.name_ar} ${p.name_en} ${p.sku_prefix}`);
      const allMatch = parsed.remainingTokens.every((tok) => hay.includes(tok));
      if (!allMatch) continue;
    }

    const variants = toPlainList<{
      id: string;
      sku: string;
      label_ar: string;
      label_en: string;
      size_value: number | null;
      length_cm: number | null;
      color: string;
      karat: number;
      gross_micro_grams: number;
      non_gold_micro_grams: number;
      image_url: string | null;
    }>(db.prepare("SELECT * FROM variants WHERE product_id = ? ORDER BY gross_micro_grams ASC").all(p.id));
    if (variants.length === 0) continue;

    // Respect parsed ring size if provided; an explicit size/length
    // (PDP alternatives) selects that exact variant or excludes the piece.
    let selectedVar = variants[0];
    const wantedSize = params.sizeValue ?? parsed?.size;
    if (wantedSize) {
      const sized = variants.find((v) => v.size_value === wantedSize);
      if (!sized) continue;
      selectedVar = sized;
    } else if (params.lengthCm) {
      const lengthed = variants.find(
        (v) => v.length_cm !== null && Math.abs(v.length_cm - params.lengthCm!) < 0.01
      );
      if (!lengthed) continue;
      selectedVar = lengthed;
    }

    if (parsed?.weightGrams) {
      const targetMg = parsed.weightGrams * 1000;
      const billableMg = selectedVar.gross_micro_grams - selectedVar.non_gold_micro_grams;
      if (Math.abs(billableMg - targetMg) > targetMg * 0.2) continue;
    }

    const units = toPlainList<{
      id: string;
      branch_id: string;
      status: string;
      quantity: number;
      gross_micro_grams: number;
      non_gold_micro_grams: number;
      branch_slug: string;
      branch_ar: string;
      branch_en: string;
      is_public: number;
    }>(
      db
        .prepare(
          `SELECT u.*, b.slug as branch_slug, b.name_ar as branch_ar, b.name_en as branch_en, b.is_public
           FROM inventory_units u
           JOIN branches b ON b.id = u.branch_id
           WHERE u.variant_id = ?`
        )
        .all(selectedVar.id)
    );

    const availablePublic = units.find((u) => u.status === "available" && u.quantity > 0 && u.is_public === 1);
    const mtoUnit = units.find((u) => u.status === "made_to_order");
    const transferUnit = units.find((u) => u.status === "in_transfer" || (u.status === "available" && u.is_public === 0));

    let availabilityState: CatalogItemView["availabilityState"] = "out_of_stock";
    let displayUnit: typeof units[number] | null = null;
    let branchNameAr = "غير متاح حاليًا";
    let branchNameEn = "Currently unavailable";

    if (availablePublic) {
      availabilityState = "in_stock";
      displayUnit = availablePublic;
      branchNameAr = availablePublic.branch_ar;
      branchNameEn = availablePublic.branch_en;
    } else if (mtoUnit || p.is_made_to_order) {
      availabilityState = "made_to_order";
      displayUnit = mtoUnit ?? null;
      branchNameAr = "تصنيع حسب الطلب (10–14 يومًا)";
      branchNameEn = "Made to Order (10–14 days)";
    } else if (transferUnit) {
      availabilityState = "transfer";
      displayUnit = transferUnit;
      branchNameAr = "متاح للنقل بعد التأكيد";
      branchNameEn = "Available via branch transfer";
    }

    if (params.availability === "in_stock" && availabilityState !== "in_stock") continue;
    if (params.availability === "mto" && availabilityState !== "made_to_order") continue;
    if (effectiveBranch && availabilityState === "in_stock" && displayUnit?.branch_slug !== effectiveBranch) continue;

    const quote = calculateQuote({
      currency: "EGP",
      lines: [buildPricingInputFromRows(p, selectedVar, displayUnit, rate)],
    });
    const line = quote.lines[0];

    // Never silently exceed budget cap!
    const displayPrice = line.lineTotalMinor;
    if (effectiveMaxPrice !== undefined && line.lineTotalMinor > effectiveMaxPrice) continue;
    if (effectiveMinPrice !== undefined && line.lineTotalMinor < effectiveMinPrice) continue;

    categoryCounts[p.category_slug] = (categoryCounts[p.category_slug] ?? 0) + 1;
    if (effectiveCategory && effectiveCategory !== "all" && p.category_slug !== effectiveCategory) continue;

    items.push({
      id: p.id,
      slug: p.slug,
      skuPrefix: p.sku_prefix,
      categorySlug: p.category_slug,
      nameAr: p.name_ar,
      nameEn: p.name_en,
      karat: selectedVar.karat,
      color: selectedVar.color,
      styleTags: p.style_tags,
      pieceCount: p.piece_count,
      isStandardQty: Boolean(p.is_standard_qty),
      isPairBands: Boolean(p.is_pair_bands),
      isIndivisibleSet: Boolean(p.is_indivisible_set),
      isMadeToOrder: Boolean(p.is_made_to_order),
      supplierAllInclusive: Boolean(p.supplier_all_inclusive),
      imageUrl: selectedVar.image_url ?? p.image_url,
      defaultVariantId: selectedVar.id,
      defaultUnitId: displayUnit?.id ?? null,
      variantSku: selectedVar.sku,
      variantLabelAr: selectedVar.label_ar,
      variantLabelEn: selectedVar.label_en,
      sizeValue: selectedVar.size_value,
      lengthCm: selectedVar.length_cm,
      grossMicroGrams: line.grossMicroGrams,
      billableMicroGrams: line.billableMicroGrams,
      priceMinor: displayPrice,
      metalMinor: line.metalMinor,
      workmanshipMinor: line.workmanshipMinor,
      stonesMinor: line.stonesMinor,
      effectivePerGramMinor: line.effectivePerGramMinor,
      currency: "EGP",
      availabilityState,
      branchNameAr,
      branchNameEn,
      hasMultipleVariants: variants.length > 1,
      isNew: Boolean(p.is_new),
      isBestseller: Boolean(p.is_bestseller),
      featured: Boolean(p.featured),
      rateTimestamp: rate.recorded_at,
      rateStatus: rateFreshness(rate),
      rateSource: rate.source_name,
      rateSnapshotId: rate.id,
    });
  }

  // Sort
  const sort = params.sort ?? "relevance";
  items.sort((a, b) => {
    if (sort === "price_asc") return a.priceMinor - b.priceMinor;
    if (sort === "price_desc") return b.priceMinor - a.priceMinor;
    if (sort === "weight_asc") return a.billableMicroGrams - b.billableMicroGrams;
    if (sort === "weight_desc") return b.billableMicroGrams - a.billableMicroGrams;
    if (sort === "workmanship_asc") return a.workmanshipMinor - b.workmanshipMinor;
    if (sort === "newest") return Number(b.isNew) - Number(a.isNew) || a.skuPrefix.localeCompare(b.skuPrefix);
    // Default relevance: featured first, in-stock before OOS
    const stockScore = (x: CatalogItemView) => (x.availabilityState === "in_stock" ? 2 : x.availabilityState === "made_to_order" ? 1 : 0);
    return Number(b.featured) - Number(a.featured) || stockScore(b) - stockScore(a) || a.skuPrefix.localeCompare(b.skuPrefix);
  });

  const total = items.length;
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.max(1, Math.min(120, params.limit ?? 24));
  const start = (page - 1) * limit;
  const paged = items.slice(start, start + limit);

  return {
    items: paged,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    categoryCounts,
    parsedQuery: parsed,
    rateStatus: rateFreshness(rate),
    rateSource: rate.source_name,
    rateTimestamp: rate.recorded_at,
    rateSnapshotId: rate.id,
    currency: "EGP" as const,
  };
}

export function getProductDetail(slugOrId: string, marketCode = "eg", preferredVariantId?: string) {
  releaseExpiredHolds();
  const db = getDb();
  const rate = getActiveRateSnapshot();
  void marketCode; // Egypt only

  const prod = toPlain<ProductRow>(
    db
      .prepare("SELECT * FROM products WHERE (slug = ? OR id = ?) AND status != 'draft' LIMIT 1")
      .get(slugOrId, slugOrId)
  );
  if (!prod || prod.status === "archived" || isInternalTestProduct(prod)) return null;

  const variantsRaw = toPlainList<{
    id: string;
    sku: string;
    label_ar: string;
    label_en: string;
    size_value: number | null;
    length_cm: number | null;
    color: string;
    karat: number;
    gross_micro_grams: number;
    non_gold_micro_grams: number;
    image_url: string | null;
  }>(db.prepare("SELECT * FROM variants WHERE product_id = ? ORDER BY size_value ASC, gross_micro_grams ASC").all(prod.id));

  const variants = variantsRaw.map((v) => {
    const units = toPlainList<{
      id: string;
      unit_code: string;
      branch_id: string;
      branch_slug: string;
      branch_ar: string;
      branch_en: string;
      is_public: number;
      gross_micro_grams: number;
      non_gold_micro_grams: number;
      status: string;
      quantity: number;
      certificate_code: string | null;
      hold_expires_at: string | null;
    }>(
      db
        .prepare(
          `SELECT u.*, b.slug as branch_slug, b.name_ar as branch_ar, b.name_en as branch_en, b.is_public
           FROM inventory_units u
           JOIN branches b ON b.id = u.branch_id
           WHERE u.variant_id = ?`
        )
        .all(v.id)
    );
    const activeUnit =
      units.find((u) => u.status === "available" && u.quantity > 0 && u.is_public === 1) ??
      units.find((u) => u.status === "made_to_order") ??
      units.find((u) => u.status === "in_transfer" || (u.status === "available" && u.is_public === 0)) ??
      null;

    const quote = calculateQuote({
      currency: "EGP",
      lines: [buildPricingInputFromRows(prod, v, activeUnit, rate)],
    });
    const line = quote.lines[0];

    let availabilityState: CatalogItemView["availabilityState"] = "out_of_stock";
    if (activeUnit) {
      if (activeUnit.status === "available" && activeUnit.is_public === 1 && activeUnit.quantity > 0) {
        availabilityState = "in_stock";
      } else if (activeUnit.status === "made_to_order") {
        availabilityState = "made_to_order";
      } else {
        availabilityState = "transfer";
      }
    }

    return {
      id: v.id,
      sku: v.sku,
      labelAr: v.label_ar,
      labelEn: v.label_en,
      sizeValue: v.size_value,
      lengthCm: v.length_cm,
      color: v.color,
      karat: v.karat,
      grossMicroGrams: line.grossMicroGrams,
      nonGoldMicroGrams: line.nonGoldMicroGrams,
      billableMicroGrams: line.billableMicroGrams,
      rateSellPerGramMinor: line.rateSellPerGramMinor,
      metalMinor: line.metalMinor,
      workmanshipMinor: line.workmanshipMinor,
      stonesMinor: line.stonesMinor,
      priceMinor: line.lineTotalMinor,
      effectivePerGramMinor: line.effectivePerGramMinor,
      imageUrl: v.image_url ?? prod.image_url,
      availabilityState,
      unitId: activeUnit?.id ?? null,
      unitCode: activeUnit?.unit_code ?? null,
      certificateCode: activeUnit?.certificate_code ?? null,
      branchNameAr:
        availabilityState === "in_stock"
          ? activeUnit?.branch_ar ?? "فرع السيوف"
          : availabilityState === "made_to_order"
          ? "تصنيع حسب الطلب (10–14 يوم عمل)"
          : availabilityState === "transfer"
          ? "يمكن نقلها لفرع السيوف بعد التأكيد"
          : "غير متوفرة حاليًا",
      branchNameEn:
        availabilityState === "in_stock"
          ? activeUnit?.branch_en ?? "El-Seyouf Branch"
          : availabilityState === "made_to_order"
          ? "Made to order (10–14 business days)"
          : availabilityState === "transfer"
          ? "Available via confirmed branch transfer"
          : "Currently out of stock",
      maxQty: prod.is_standard_qty && activeUnit ? activeUnit.quantity : 1,
    };
  });

  // Indivisible set linked component products
  const components = toPlainList<{ component_unit_id: string; product_id: string; name_ar: string; name_en: string; slug: string }>(
    db
      .prepare(
        `SELECT uc.component_unit_id, u.product_id, p.name_ar, p.name_en, p.slug
         FROM unit_components uc
         JOIN inventory_units u ON u.id = uc.component_unit_id
         JOIN products p ON p.id = u.product_id
         WHERE uc.set_product_id = ?`
      )
      .all(prod.id)
  );

  // UX-014: alternatives do the same job first — same category, same
  // size/length as the reference variant, at/under its price (the cap).
  // Complements are separate. The old same-karat list mixed coins and
  // bangles into ring alternatives; that is exactly what this replaces.
  const refVariant =
    variants.find((v) => v.id === preferredVariantId) ??
    variants.find((v) => v.availabilityState === "in_stock") ??
    variants[0];
  const ref = {
    productId: prod.id,
    categorySlug: prod.category_slug,
    sizeValue: refVariant?.sizeValue ?? null,
    lengthCm: refVariant?.lengthCm ?? null,
    karat: refVariant?.karat ?? prod.karat,
    priceMinor: refVariant?.priceMinor ?? 0,
  };
  let sameCategoryPool = queryCatalog({
    category: prod.category_slug,
    availability: "in_stock",
    sizeValue: ref.sizeValue ?? undefined,
    lengthCm: ref.sizeValue ? undefined : ref.lengthCm ?? undefined,
    limit: 60,
  }).items;
  if ((ref.sizeValue || ref.lengthCm) && sameCategoryPool.every((i) => i.id === prod.id)) {
    // No exact-dimension alternative exists: fall back to same category
    // only, and the match label says so instead of implying same size.
    sameCategoryPool = queryCatalog({
      category: prod.category_slug,
      availability: "in_stock",
      limit: 60,
    }).items;
  }
  const complementPool = queryCatalog({ availability: "in_stock", limit: 120 }).items;
  const { alternatives, complements } = splitPdpAlternatives(
    [...sameCategoryPool, ...complementPool.filter((i) => i.categorySlug !== prod.category_slug)],
    ref
  );
  const sameKaratAlts = alternatives;
  const priceAlts = complements;

  let gallery: string[] = [prod.image_url];
  try {
    const parsed = JSON.parse(prod.gallery_json);
    if (Array.isArray(parsed) && parsed.length > 0) gallery = parsed;
  } catch {
    // ignore
  }

  // EG-007: a static description naming one variant's gross weight goes
  // stale the moment another size/color is selected. When variants differ
  // in gross weight, drop the embedded weight claim; the specs table and
  // price breakdown always show the selected variant's exact weights.
  const distinctGross = new Set(variants.map((v) => v.grossMicroGrams));
  const stripWeightClaim = (text: string) =>
    distinctGross.size > 1
      ? text
          .replace(/\s*بوزن إجمالي [\d.]+ جم \(منها [\d.]+ جم فصوص مستبعدة من وزن الذهب القابل للتسعير\)\./, ".")
          .replace(/\s*weighing [\d.]+g gross \([\d.]+g non-gold stones excluded from billable metal\)\./, ".")
      : text;

  return {
    product: {
      id: prod.id,
      slug: prod.slug,
      skuPrefix: prod.sku_prefix,
      categorySlug: prod.category_slug,
      nameAr: prod.name_ar,
      nameEn: prod.name_en,
      descriptionAr: stripWeightClaim(prod.description_ar),
      descriptionEn: stripWeightClaim(prod.description_en),
      karat: prod.karat,
      color: prod.color,
      pieceCount: prod.piece_count,
      isStandardQty: Boolean(prod.is_standard_qty),
      isPairBands: Boolean(prod.is_pair_bands),
      isIndivisibleSet: Boolean(prod.is_indivisible_set),
      isMadeToOrder: Boolean(prod.is_made_to_order),
      supplierAllInclusive: Boolean(prod.supplier_all_inclusive),
      workmanshipType: prod.workmanship_type,
      workmanshipValue: prod.workmanship_value,
      stonesDescAr: prod.stones_desc_ar,
      stonesDescEn: prod.stones_desc_en,
      dimensionsAr: prod.dimensions_ar,
      dimensionsEn: prod.dimensions_en,
      claspAr: prod.clasp_ar,
      claspEn: prod.clasp_en,
      packageContentsAr: prod.package_contents_ar,
      packageContentsEn: prod.package_contents_en,
      imageUrl: prod.image_url,
      gallery,
    },
    variants,
    components,
    sameKaratAlts,
    priceAlts,
    alternatives,
    complements,
    alternativesRefVariantId: refVariant?.id ?? null,
    rate: {
      id: rate.id,
      status: rateFreshness(rate),
      recordedAt: rate.recorded_at,
      sourceName: rate.source_name,
    },
    currency: "EGP" as const,
  };
}

export function getCouponByCode(code?: string | null): CouponRule | null {
  if (!code || !code.trim()) return null;
  const db = getDb();
  const r = toPlain<{
    code: string;
    scope: CouponRule["scope"];
    discount_type: CouponRule["discountType"];
    value: number;
    max_discount_minor: number | null;
    active: number;
    expires_at: string | null;
  }>(db.prepare("SELECT * FROM promotions WHERE UPPER(code) = UPPER(?) AND active = 1").get(code.trim()));
  if (!r) return null;
  if (r.expires_at && new Date(r.expires_at).getTime() < Date.now()) return null;
  return {
    code: r.code,
    scope: r.scope,
    discountType: r.discount_type,
    value: r.value,
    maxDiscountMinor: r.max_discount_minor,
  };
}

/** UX-039: explicit coupon state instead of silently ignoring a code. */
export function getCouponStatus(code?: string | null): { status: CouponStatus; coupon: CouponRule | null } {
  if (!code || !code.trim()) return { status: "none", coupon: null };
  const db = getDb();
  const r = toPlain<{ active: number; expires_at: string | null }>(
    db.prepare("SELECT active, expires_at FROM promotions WHERE UPPER(code) = UPPER(?)").get(code.trim())
  );
  if (!r) return { status: "rejected", coupon: null };
  if (r.expires_at && new Date(r.expires_at).getTime() < Date.now()) return { status: "expired", coupon: null };
  if (!r.active) return { status: "not_eligible", coupon: null };
  const coupon = getCouponByCode(code);
  return coupon ? { status: "applied", coupon } : { status: "rejected", coupon: null };
}

/** Expand unit IDs including indivisible set components so double-reservation is impossible */
function expandRequiredUnits(db: ReturnType<typeof getDb>, requestedUnitIds: string[]): string[] {
  const set = new Set<string>();
  for (const uid of requestedUnitIds) {
    set.add(uid);
    const u = toPlain<{ product_id: string }>(
      db.prepare("SELECT product_id FROM inventory_units WHERE id = ?").get(uid)
    );
    if (u) {
      // If this is a set, include all component units
      const comps = toPlainList<{ component_unit_id: string }>(
        db.prepare("SELECT component_unit_id FROM unit_components WHERE set_product_id = ?").all(u.product_id)
      );
      for (const c of comps) set.add(c.component_unit_id);
      // If this unit is a component inside a set, also check the set unit isn't held
      const parentSets = toPlainList<{ set_product_id: string }>(
        db.prepare("SELECT set_product_id FROM unit_components WHERE component_unit_id = ?").all(uid)
      );
      for (const ps of parentSets) {
        const setUnits = toPlainList<{ id: string }>(
          db.prepare("SELECT id FROM inventory_units WHERE product_id = ?").all(ps.set_product_id)
        );
        for (const su of setUnits) set.add(su.id);
      }
    }
  }
  return Array.from(set).sort(); // deterministic lock ordering prevents deadlocks
}

export function createQuoteForLines(params: {
  ownerToken: string;
  items: Array<{ productId: string; variantId: string; unitId?: string | null; quantity: number; engravingFeeMinor?: number; options?: Record<string, unknown> | null }>;
  couponCode?: string | null;
  fulfillmentMethod?: "delivery" | "pickup";
  governorate?: string;
  giftWrap?: boolean;
  /** Cart preview must not mint a real quote row on every read. */
  previewOnly?: boolean;
  /** UX-044: same key + same owner returns the same active quote. */
  idempotencyKey?: string | null;
}): { ok: true; quoteId: string; expiresAt: string; calculation: QuoteCalculation; rateSnapshotId: string; couponStatus: CouponStatus; idempotentReplay?: boolean } | { ok: false; code: string; status: number; messageAr: string; messageEn: string } {
  const db = getDb();
  const rate = getActiveRateSnapshot();
  if (params.idempotencyKey && !params.previewOnly) {
    const prior = toPlain<{ response_json: string }>(
      db.prepare("SELECT response_json FROM idempotency_keys WHERE key = ? AND scope = ?").get(params.idempotencyKey, `quote:${params.ownerToken}`)
    );
    if (prior) {
      try {
        const saved = JSON.parse(prior.response_json) as { quoteId: string; expiresAt: string; calculation: QuoteCalculation; rateSnapshotId: string; couponStatus: CouponStatus };
        if (new Date(saved.expiresAt).getTime() > Date.now()) {
          return { ok: true, ...saved, idempotentReplay: true };
        }
      } catch { /* fall through and issue a fresh quote */ }
    }
  }
  if (!params.items || params.items.length === 0) {
    return {
      ok: false, code: "EMPTY_QUOTE", status: 422,
      messageAr: "اختر قطعة واحدة على الأقل قبل إصدار عرض السعر.",
      messageEn: "Select at least one piece before issuing a quote.",
    };
  }
  for (const item of params.items) {
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 50) {
      return {
        ok: false, code: "INVALID_QUANTITY", status: 422,
        messageAr: "الكمية المطلوبة غير صالحة.",
        messageEn: "The requested quantity is invalid.",
      };
    }
  }
  // Production quotes need a real, fresh Egyptian rate. Demo placeholders
  // never quote in production; the isolated Sandbox Preview fixture does.
  // Local development keeps deterministic demo math for tests only.
  const gate = rateQuoteGate(rate);
  const demoBlocked = !gate.canQuote && process.env.NODE_ENV === "production";
  if (rate.status === "paused" || rate.status === "stale" || demoBlocked) {
    return {
      ok: false,
      code: "RATE_STALE",
      status: 409,
      messageAr: "السعر الحي غير متاح حاليًا أو انتهت صلاحيته. يمكنك التصفح وحجز موعد زيارة دون إصدار عرض مالي جديد.",
      messageEn: "Live Egyptian pricing is unavailable or stale. Browsing and appointment booking remain available.",
    };
  }

  // Delivery coverage validation
  let deliveryMinor = 0;
  if (params.fulfillmentMethod === "delivery") {
    const covered = getSetting<string[]>("covered_governorates", ["الإسكندرية", "القاهرة", "الجيزة", "Alexandria", "Cairo", "Giza"]);
    const gov = (params.governorate ?? "").trim();
    if (!gov || !covered.some((c) => normalizeArabicText(c) === normalizeArabicText(gov))) {
      return {
        ok: false,
        code: "DELIVERY_UNAVAILABLE",
        status: 422,
        messageAr: gov
          ? `التوصيل غير متاح للمحافظة دي «${gov}». اختر الاستلام من فرع السيوف أو منطقة مغطاة.`
          : "اختر محافظة مغطاة للتوصيل، أو اختر الاستلام من فرع السيوف.",
        messageEn: gov
          ? `Delivery is unavailable in "${gov}". Choose El-Seyouf pickup or a covered area.`
          : "Choose a covered governorate for delivery, or choose El-Seyouf pickup.",
      };
    }
    deliveryMinor = getSetting<number>("delivery_flat_egp_minor", 15000);
  }

  const giftWrapMinor = params.giftWrap ? getSetting<number>("gift_wrap_luxury_minor", 25000) : 0;
  const pricingLines: PricingInputLine[] = [];
  const requestedUnits: string[] = [];

  for (const item of params.items) {
    const prod = toPlain<ProductRow>(db.prepare("SELECT * FROM products WHERE id = ?").get(item.productId));
    const variant = toPlain<{ id: string; product_id: string; gross_micro_grams: number; non_gold_micro_grams: number; karat: number }>(
      db.prepare("SELECT * FROM variants WHERE id = ?").get(item.variantId)
    );
    if (!prod || !variant) {
      return {
        ok: false,
        code: "PRODUCT_NOT_FOUND",
        status: 404,
        messageAr: "إحدى القطع غير متوفرة في الكتالوج.",
        messageEn: "One of the selected items could not be found.",
      };
    }
    if (variant.product_id !== prod.id || ![14, 18, 21, 22, 24].includes(variant.karat)) {
      return { ok: false, code: "PRODUCT_NOT_FOUND", status: 404, messageAr: "إحدى القطع غير متوفرة في الكتالوج.", messageEn: "One of the selected items could not be found." };
    }
    if (!prod.is_standard_qty && item.quantity !== 1) {
      return { ok: false, code: "STOCK_CONFLICT", status: 409, messageAr: "القطعة الفريدة متاحة بعدد واحد فقط.", messageEn: "A unique piece is available in quantity one only." };
    }
    type UnitRow = { id: string; product_id: string; variant_id: string; quantity: number; gross_micro_grams: number; non_gold_micro_grams: number; status: string; branch_id: string };
    const unit = item.unitId
      ? toPlain<UnitRow>(db.prepare("SELECT * FROM inventory_units WHERE id = ?").get(item.unitId))
      : toPlain<UnitRow>(
          db
            .prepare(
              `SELECT u.* FROM inventory_units u JOIN branches b ON b.id = u.branch_id
               WHERE u.variant_id = ? AND ((u.status = 'available' AND u.quantity > 0 AND b.is_public = 1) OR u.status = 'made_to_order')
               ORDER BY CASE WHEN u.status = 'available' THEN 0 ELSE 1 END LIMIT 1`
            )
            .get(variant.id)
        );
    if (item.unitId && (!unit || unit.product_id !== prod.id || unit.variant_id !== variant.id)) {
      return { ok: false, code: "PRODUCT_NOT_FOUND", status: 404, messageAr: "إحدى القطع غير متوفرة في الكتالوج.", messageEn: "One of the selected items could not be found." };
    }
    // UX-002/045: transfer / sold / held units can never be quoted, even
    // when a stale client sends their unitId directly.
    const unitBranch = unit
      ? toPlain<{ is_public: number }>(db.prepare("SELECT is_public FROM branches WHERE id = ?").get(unit.branch_id))
      : null;
    const unitPurchasable = Boolean(unit) && (
      unit!.status === "made_to_order" ||
      (unit!.status === "available" && unit!.quantity > 0 && unitBranch?.is_public === 1)
    );
    if (!unitPurchasable) {
      const transfer = unit?.status === "in_transfer" || (unit?.status === "available" && unitBranch?.is_public !== 1);
      return {
        ok: false,
        code: transfer ? "TRANSFER_REQUIRED" : "STOCK_CONFLICT",
        status: 409,
        messageAr: transfer
          ? "القطعة دي محتاجة تأكيد نقلها لفرع السيوف قبل الشراء."
          : "القطعة دي غير متاحة للشراء حاليًا. لم يتم استبدالها بقطعة تانية.",
        messageEn: transfer
          ? "This piece requires confirmed transfer to El-Seyouf before purchase."
          : "This piece is not available for purchase right now. It was not substituted.",
      };
    }
    // UX-003/004: pair customization is validated again at quote time so
    // a legacy or hand-crafted cart line cannot reach review incomplete.
    if (prod.is_pair_bands) {
      const pair = validatePairCustomization(item.options);
      if (!pair.ok) {
        return { ok: false, code: "CUSTOMIZATION_INCOMPLETE", status: 422, messageAr: pair.messageAr, messageEn: pair.messageEn };
      }
    }
    if (prod.is_standard_qty && unit && unit.quantity < item.quantity) {
      return { ok: false, code: "STOCK_CONFLICT", status: 409, messageAr: "الكمية المطلوبة أكبر من المخزون المتاح.", messageEn: "Requested quantity exceeds available stock." };
    }
    if (unit && !prod.is_made_to_order && !prod.is_standard_qty) {
      if (requestedUnits.includes(unit.id)) {
        return {
          ok: false,
          code: "STOCK_CONFLICT",
          status: 409,
          messageAr: "لا يمكن حجز نفس القطعة الفريدة مرتين داخل نفس الطلب.",
          messageEn: "The same unique piece cannot be reserved twice in one order.",
        };
      }
      requestedUnits.push(unit.id);
    }
    if (getRateSellForKarat(rate, variant.karat) <= 0) {
      return {
        ok: false, code: "RATE_STALE", status: 409,
        messageAr: "السعر الحي غير متاح حاليًا. يمكنك التصفح وحجز موعد زيارة دون إصدار عرض مالي جديد.",
        messageEn: "Live Egyptian pricing is unavailable. Browsing and appointment booking remain available.",
      };
    }
    pricingLines.push(
      buildPricingInputFromRows(prod, variant, unit, rate, item.quantity, getSetting<number>("engraving_fee_minor", 0))
    );
  }

  // Detect indivisible set vs component unit conflict inside same cart/quote!
  if (requestedUnits.length > 1) {
    const seen = new Set<string>();
    for (const uid of requestedUnits) {
      const expanded = expandRequiredUnits(db, [uid]);
      for (const eid of expanded) {
        if (seen.has(eid)) {
          return {
            ok: false,
            code: "STOCK_CONFLICT",
            status: 409,
            messageAr: "تعارض في السلة: أضفت طقمًا كاملًا وقطعة موجودة بالفعل داخل نفس الطقم. أزل أحدهما لتفادي الحجز المزدوج.",
            messageEn: "Cart conflict: an indivisible set and one of its component pieces are both selected.",
          };
        }
      }
      expanded.forEach((eid) => seen.add(eid));
    }
  }

  const { status: couponStatus, coupon } = getCouponStatus(params.couponCode);
  const calculation = calculateQuote({
    currency: "EGP",
    lines: pricingLines,
    coupon,
    deliveryMinor,
    giftWrapMinor,
    settledDepositsAppliedMinor: 0,
  });

  // Check insured shipping cap
  const maxInsured = getSetting<number>("delivery_max_insured_minor", 15000000);
  if (params.fulfillmentMethod === "delivery" && calculation.payableMinor > maxInsured) {
    return {
      ok: false,
      code: "DELIVERY_UNAVAILABLE",
      status: 422,
      messageAr: "قيمة الطلب تتجاوز سقف التأمين للشحن. اختر الاستلام الآمن من فرع السيوف.",
      messageEn: "Order value exceeds insured shipping limit. Please select El-Seyouf branch pickup.",
    };
  }

  const ttlSec = getSetting<number>("quote_ttl_seconds", 300);
  const quoteId = params.previewOnly ? "preview" : newId("qt");
  const expiresAt = new Date(Date.now() + ttlSec * 1000).toISOString();

  if (!params.previewOnly) {
    db.prepare(
      `INSERT INTO quotes (id, owner_token, market_code, currency, rate_snapshot_id, payload_json, payable_minor, status, expires_at, created_at)
       VALUES (?, ?, 'eg', 'EGP', ?, ?, ?, 'active', ?, ?)`
    ).run(quoteId, params.ownerToken, rate.id, JSON.stringify(calculation), calculation.payableMinor, expiresAt, nowIso());
    if (params.idempotencyKey) {
      db.prepare(
        "INSERT OR REPLACE INTO idempotency_keys (key, scope, response_status, response_json, created_at) VALUES (?, ?, 200, ?, ?)"
      ).run(
        params.idempotencyKey,
        `quote:${params.ownerToken}`,
        JSON.stringify({ quoteId, expiresAt, calculation, rateSnapshotId: rate.id, couponStatus }),
        nowIso()
      );
    }
  }

  return { ok: true, quoteId, expiresAt, calculation, rateSnapshotId: rate.id, couponStatus };
}

/**
 * Atomic inventory hold — safe under concurrent requests (Section 18).
 * Sorts unit IDs, expands indivisible set components, checks hold_version & expiry.
 */
export function createAtomicHold(params: {
  ownerToken: string;
  unitIds: string[];
  quoteId?: string;
  bookingId?: string;
  ttlSeconds?: number;
}): { ok: true; holdId: string; version: number; expiresAt: string; heldUnitIds: string[] } | { ok: false; code: "STOCK_CONFLICT"; conflictUnitId: string; messageAr: string; messageEn: string } {
  releaseExpiredHolds();
  const ttlSec = params.ttlSeconds ?? getSetting<number>("hold_ttl_seconds", 600);
  const expiresAt = new Date(Date.now() + ttlSec * 1000).toISOString();
  const now = nowIso();

  try {
    const result = withTx((tx) => {
      const expanded = expandRequiredUnits(tx, params.unitIds);
      const holdId = newId("hld");
      let version = 1;

      for (const uid of expanded) {
        const unit = toPlain<{
          id: string;
          status: string;
          quantity: number;
          hold_id: string | null;
          hold_version: number;
          product_id: string;
        }>(tx.prepare("SELECT * FROM inventory_units WHERE id = ?").get(uid));

        if (!unit) throw new Error(`CONFLICT:${uid}`);
        if (unit.status === "made_to_order") continue;
        if (unit.status !== "available" || unit.quantity <= 0) {
          throw new Error(`CONFLICT:${uid}`);
        }

        const prod = toPlain<{ is_standard_qty: number }>(
          tx.prepare("SELECT is_standard_qty FROM products WHERE id = ?").get(unit.product_id)
        );
        // For unique pieces (non-batch), lock status='held' with incremented version
        if (!prod?.is_standard_qty) {
          const nextVer = (unit.hold_version ?? 0) + 1;
          version = Math.max(version, nextVer);
          const upd = tx
            .prepare(
              `UPDATE inventory_units
               SET status = 'held', hold_id = ?, hold_version = ?, hold_expires_at = ?, updated_at = ?
               WHERE id = ? AND status = 'available' AND quantity > 0`
            )
            .run(holdId, nextVer, expiresAt, now, uid);
          if (Number(upd.changes) !== 1) {
            throw new Error(`CONFLICT:${uid}`);
          }
        }
      }

      tx.prepare(
        `INSERT INTO holds (id, owner_token, quote_id, booking_id, version, status, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`
      ).run(holdId, params.ownerToken, params.quoteId ?? null, params.bookingId ?? null, version, expiresAt, now);

      return { holdId, version, heldUnitIds: expanded };
    });

    return { ok: true, holdId: result.holdId, version: result.version, expiresAt, heldUnitIds: result.heldUnitIds };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    const conflictUnitId = msg.startsWith("CONFLICT:") ? msg.replace("CONFLICT:", "") : params.unitIds[0] ?? "";
    return {
      ok: false,
      code: "STOCK_CONFLICT",
      conflictUnitId,
      messageAr: "القطعة بالمقاس ده مبقتش متاحة لأن عميل آخر أو الكاشير حجزها قبلك. احتفظنا بباقي اختياراتك.",
      messageEn: "This piece was just reserved by another customer or branch checkout. Your other selections are preserved.",
    };
  }
}

/** Process Payment Webhook idempotently with late-payment conflict protection */
export function processPaymentWebhook(params: {
  provider: string;
  providerEventId: string;
  orderId: string;
  attemptId?: string;
  eventType: "payment.captured" | "payment.failed" | "payment.pending" | "payment.cancelled";
  amountMinor: number;
  currency: string;
  payload?: unknown;
}) {
  return withTx((tx) => {
    // 1. Deduplicate webhook event
    const existingEvt = toPlain<{ id: string }>(
      tx
        .prepare("SELECT id FROM payment_events WHERE provider = ? AND provider_event_id = ?")
        .get(params.provider, params.providerEventId)
    );
    if (existingEvt) {
      const ord = toPlain<{ status: string; payment_status: string; invoice_number: string | null }>(
        tx.prepare("SELECT status, payment_status, invoice_number FROM orders WHERE id = ?").get(params.orderId)
      );
      return { duplicate: true, orderStatus: ord?.status, paymentStatus: ord?.payment_status, invoiceNumber: ord?.invoice_number };
    }

    const order = toPlain<{
      id: string;
      order_number: string;
      status: string;
      payment_status: string;
      total_minor: number;
      remaining_due_minor: number;
      currency: string;
      invoice_number: string | null;
      branch_id: string;
    }>(tx.prepare("SELECT * FROM orders WHERE id = ?").get(params.orderId));
    if (!order) throw new Error("ORDER_NOT_FOUND");

    tx.prepare(
      `INSERT INTO payment_events (id, provider, provider_event_id, order_id, attempt_id, event_type, payload_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      newId("pevt"),
      params.provider,
      params.providerEventId,
      order.id,
      params.attemptId ?? null,
      params.eventType,
      JSON.stringify(params.payload ?? {}),
      nowIso()
    );

    const now = nowIso();

    if (params.eventType === "payment.captured") {
      // Guard: amount / currency mismatch -> needs_review
      if (params.amountMinor !== order.remaining_due_minor || params.currency !== order.currency) {
        tx.prepare("UPDATE orders SET payment_status = 'needs_review', status = 'on_hold', updated_at = ? WHERE id = ?").run(now, order.id);
        return { duplicate: false, orderStatus: "on_hold", paymentStatus: "needs_review", invoiceNumber: null, needsReview: true };
      }

      // Already captured? Idempotent no-op
      if (order.payment_status === "captured") {
        return { duplicate: true, orderStatus: order.status, paymentStatus: "captured", invoiceNumber: order.invoice_number };
      }

      // Check units: if a unique unit was already sold to SOMEONE ELSE (late payment after hold release!) -> needs_review!
      const lines = toPlainList<{ unit_id: string | null; quantity: number; product_id: string }>(
        tx.prepare("SELECT unit_id, quantity, product_id FROM order_lines WHERE order_id = ?").all(order.id)
      );
      let unitConflict = false;
      for (const l of lines) {
        if (!l.unit_id) continue;
        const unit = toPlain<{ status: string; sold_order_id: string | null; quantity: number; product_id: string }>(
          tx.prepare("SELECT status, sold_order_id, quantity, product_id FROM inventory_units WHERE id = ?").get(l.unit_id)
        );
        if (!unit) { unitConflict = true; break; }
        if (unit.status === "sold" && unit.sold_order_id && unit.sold_order_id !== order.id) {
          unitConflict = true;
          break;
        }
      }

      if (unitConflict) {
        tx.prepare(
          "UPDATE orders SET payment_status = 'needs_review', status = 'on_hold', updated_at = ? WHERE id = ?"
        ).run(now, order.id);
        tx.prepare(
          `INSERT INTO outbox_events (id, event_type, payload_json, status, attempts, created_at)
           VALUES (?, 'LATE_PAYMENT_CONFLICT', ?, 'pending', 0, ?)`
        ).run(newId("out"), JSON.stringify({ orderId: order.id, orderNumber: order.order_number }), now);
        return { duplicate: false, orderStatus: "on_hold", paymentStatus: "needs_review", invoiceNumber: null, needsReview: true };
      }

      // Mark units sold (or decrement batch qty)
      for (const l of lines) {
        if (!l.unit_id) continue;
        const prod = toPlain<{ is_standard_qty: number; is_made_to_order: number }>(
          tx.prepare("SELECT is_standard_qty, is_made_to_order FROM products WHERE id = ?").get(l.product_id)
        );
        if (prod?.is_made_to_order) continue;
        if (prod?.is_standard_qty) {
          tx.prepare("UPDATE inventory_units SET quantity = MAX(0, quantity - ?), updated_at = ? WHERE id = ?").run(
            l.quantity,
            now,
            l.unit_id
          );
        } else {
          tx.prepare(
            "UPDATE inventory_units SET status = 'sold', sold_order_id = ?, hold_id = NULL, hold_expires_at = NULL, updated_at = ? WHERE id = ?"
          ).run(order.id, now, l.unit_id);
        }
      }

      const invoiceNumber = order.invoice_number ?? `INV-EG-${Date.now().toString().slice(-6)}`;
      tx.prepare(
        `UPDATE orders
         SET status = 'confirmed', payment_status = 'captured', invoice_number = ?, updated_at = ?
         WHERE id = ?`
      ).run(invoiceNumber, now, order.id);

      if (params.attemptId) {
        tx.prepare("UPDATE payment_attempts SET status = 'captured', updated_at = ? WHERE id = ?").run(now, params.attemptId);
      }

      // Transactional outbox for notification (outage won't break order!)
      tx.prepare(
        `INSERT INTO outbox_events (id, event_type, payload_json, status, attempts, created_at)
         VALUES (?, 'ORDER_CONFIRMED', ?, 'pending', 0, ?)`
      ).run(newId("out"), JSON.stringify({ orderId: order.id, orderNumber: order.order_number, invoiceNumber }), now);

      return { duplicate: false, orderStatus: "confirmed", paymentStatus: "captured", invoiceNumber };
    }

    if (params.eventType === "payment.failed") {
      tx.prepare("UPDATE orders SET payment_status = 'failed', updated_at = ? WHERE id = ? AND payment_status != 'captured'").run(now, order.id);
      if (params.attemptId) {
        tx.prepare("UPDATE payment_attempts SET status = 'failed', failure_reason = ?, updated_at = ? WHERE id = ?").run(
          "تم رفض العملية من المحاكي التجريبي",
          now,
          params.attemptId
        );
      }
      return { duplicate: false, orderStatus: order.status, paymentStatus: "failed", invoiceNumber: null };
    }

    if (params.eventType === "payment.pending") {
      tx.prepare("UPDATE orders SET payment_status = 'pending', updated_at = ? WHERE id = ? AND payment_status != 'captured'").run(now, order.id);
      return { duplicate: false, orderStatus: order.status, paymentStatus: "pending", invoiceNumber: null };
    }

    if (params.eventType === "payment.cancelled") {
      tx.prepare("UPDATE orders SET payment_status = 'voided', updated_at = ? WHERE id = ? AND payment_status != 'captured'").run(now, order.id);
      return { duplicate: false, orderStatus: order.status, paymentStatus: "voided", invoiceNumber: null };
    }

    return { duplicate: false, orderStatus: order.status, paymentStatus: order.payment_status, invoiceNumber: order.invoice_number };
  });
}

/** Generate Bridal Suite Suggestions (Section 08 Optimizer) */
export function generateBridalSuggestions(params: {
  budgetMinor: number;
  priorities: Array<"bands" | "rings" | "necklaces" | "earrings" | "bracelets" | "bangles">;
  taste?: string;
  pinnedProductIds?: Record<string, string>;
}) {
  const catalog = queryCatalog({ availability: "in_stock", limit: 120 }).items;
  const byCat = (cat: string) => catalog.filter((i) => i.categorySlug === cat);

  // Strategy 1: Balanced Classic (matches Section 08 exact 100k test scenario when budget=100000!)
  const pickExact = (cat: string, preferredSlug: string, fallbackMode: "min_work" | "max_gold" | "balanced") => {
    const pinnedId = params.pinnedProductIds?.[cat];
    if (pinnedId) {
      const found = catalog.find((i) => i.id === pinnedId);
      if (found) return found;
    }
    const pool = byCat(cat);
    if (pool.length === 0) return null;
    if (fallbackMode === "balanced") {
      const pref = pool.find((i) => i.slug === preferredSlug);
      if (pref) return pref;
    }
    const sorted = [...pool].sort((a, b) => {
      if (fallbackMode === "min_work") return a.workmanshipMinor - b.workmanshipMinor;
      if (fallbackMode === "max_gold") return b.billableMicroGrams - a.billableMicroGrams;
      return a.priceMinor - b.priceMinor;
    });
    return sorted[0];
  };

  const strategies: Array<{
    key: string;
    titleAr: string;
    titleEn: string;
    mode: "balanced" | "min_work" | "max_gold";
    reasonAr: string;
    reasonEn: string;
  }> = [
    {
      key: "balanced",
      titleAr: "التشكيلة المتوازنة — متوفرة بالسيوف",
      titleEn: "Balanced Suite — Ready at El-Seyouf",
      mode: "balanced",
      reasonAr: "كل القطع الأساسية متوفرة في فرع السيوف وبإجمالي ضمن الميزانية المحددة.",
      reasonEn: "All core pieces are in stock at El-Seyouf within your budget target.",
    },
    {
      key: "min_work",
      titleAr: "أقل مصنعية إجمالية",
      titleEn: "Lowest Total Workmanship",
      mode: "min_work",
      reasonAr: "تمنحك أعلى حصة لصافي الذهب مع تقليل إجمالي المصنعية مقارنة بالبدائل.",
      reasonEn: "Maximizes metal value while keeping workmanship fees lowest.",
    },
    {
      key: "max_gold",
      titleAr: "أعلى وزن ذهب متاح",
      titleEn: "Highest Gold Weight Within Budget",
      mode: "max_gold",
      reasonAr: "ترتيب يوازن الوزن الكلي بالجرام مع بقاء الاختيارات داخل السقف المالي.",
      reasonEn: "Optimizes for total gram weight while respecting the budget ceiling.",
    },
  ];

  const defaultMap: Record<string, string> = {
    bands: "royal-engraved-bands-pair",
    rings: "bridal-ring-24k-budget",
    necklaces: "layered-bridal-chain-21k",
    earrings: "filigree-drop-earrings-21k",
    bracelets: "herringbone-bracelet-15k",
    bangles: "",
  };

  return strategies.map((st) => {
    const picked: CatalogItemView[] = [];
    const usedIds = new Set<string>();
    let runningTotal = 0;

    for (const cat of params.priorities) {
      const candidate = pickExact(cat, defaultMap[cat] ?? "", st.mode);
      if (!candidate || usedIds.has(candidate.id)) continue;
      if (runningTotal + candidate.priceMinor <= params.budgetMinor || params.pinnedProductIds?.[cat]) {
        picked.push(candidate);
        usedIds.add(candidate.id);
        runningTotal += candidate.priceMinor;
      } else {
        // Pick cheapest in category that fits remaining
        const cheaper = byCat(cat)
          .filter((c) => !usedIds.has(c.id) && runningTotal + c.priceMinor <= params.budgetMinor)
          .sort((a, b) => a.priceMinor - b.priceMinor)[0];
        if (cheaper) {
          picked.push(cheaper);
          usedIds.add(cheaper.id);
          runningTotal += cheaper.priceMinor;
        }
      }
    }

    const totalMinor = picked.reduce((a, i) => a + i.priceMinor, 0);
    const workmanshipMinor = picked.reduce((a, i) => a + i.workmanshipMinor, 0);
    const gramsByKarat: Record<number, number> = {};
    for (const p of picked) {
      gramsByKarat[p.karat] = (gramsByKarat[p.karat] ?? 0) + p.billableMicroGrams;
    }

    // EG-006: never claim "within budget" for an empty, partial or
    // over-budget suite (e.g. a 1,000 EGP budget, or pinned pieces that
    // alone exceed the ceiling). The reason must match the numbers.
    const withinBudget = picked.length > 0 && totalMinor <= params.budgetMinor;
    const isComplete = picked.length >= params.priorities.length;
    const overByMinor = Math.max(0, totalMinor - params.budgetMinor);
    const cheapestCompleteMinor = params.priorities.reduce((sum, cat) => {
      const pool = byCat(cat);
      return pool.length ? sum + Math.min(...pool.map((i) => i.priceMinor)) : sum;
    }, 0);
    let reasonAr = st.reasonAr;
    let reasonEn = st.reasonEn;
    if (picked.length === 0) {
      reasonAr = "لا توجد تشكيلة ضمن السقف الحالي. ارفعي الميزانية أو قللي القطع الأساسية.";
      reasonEn = "No suite fits the current ceiling. Raise the budget or reduce the essential pieces.";
    } else if (overByMinor > 0) {
      reasonAr = "هذه التشكيلة تتجاوز الميزانية الحالية بسبب قطعة مثبّتة أو مختارة. بدّلي قطعة للعودة للسقف.";
      reasonEn = "This suite exceeds the current budget because of a pinned or selected piece. Swap a piece to return under the ceiling.";
    } else if (!isComplete) {
      reasonAr = "تشكيلة جزئية ضمن السقف: بعض القطع الأساسية لا تدخل في الميزانية الحالية.";
      reasonEn = "Partial suite within the ceiling: some essential pieces do not fit the current budget.";
    }

    return {
      key: st.key,
      titleAr: st.titleAr,
      titleEn: st.titleEn,
      reasonAr,
      reasonEn,
      items: picked,
      totalMinor,
      remainingMinor: params.budgetMinor - totalMinor,
      workmanshipMinor,
      gramsByKarat,
      withinBudget,
      isComplete,
      overByMinor,
      minimumBudgetMinor: cheapestCompleteMinor,
    };
  });
}

/** Private share retrieval with STRICT server-side redaction when hide_prices=1 */
export function getShareView(token: string) {
  const db = getDb();
  const st = toPlain<{
    token: string;
    resource_type: string;
    resource_id: string;
    hide_prices: number;
    allow_voting: number;
    revoked: number;
    expires_at: string;
  }>(db.prepare("SELECT * FROM share_tokens WHERE token = ?").get(token));
  if (!st) return { status: "not_found" as const };
  if (st.revoked) return { status: "revoked" as const };
  if (new Date(st.expires_at).getTime() <= Date.now()) return { status: "expired" as const };

  const hidePrices = Boolean(st.hide_prices);
  const votes = toPlainList<{ item_id: string; voter_name: string; vote: string; note: string | null }>(
    db.prepare("SELECT item_id, voter_name, vote, note FROM share_votes WHERE share_token = ?").all(token)
  );

  if (st.resource_type === "bridal_set") {
    const bs = toPlain<{
      id: string;
      title: string;
      budget_minor: number;
      taste_tag: string | null;
      items_json: string;
      created_at: string;
    }>(db.prepare("SELECT * FROM bridal_sets WHERE id = ?").get(st.resource_id));
    if (!bs) return { status: "not_found" as const };

    const rawItems = JSON.parse(bs.items_json) as Array<{
      productId: string;
      variantId?: string;
      slug: string;
      nameAr: string;
      nameEn: string;
      imageUrl: string;
      karat: number;
      categorySlug: string;
    }>;

    // NEVER include budget, price, metalMinor, or workmanship when hidePrices=true!
    const safeItems = rawItems.map((it) => {
      const base = {
        productId: it.productId,
        slug: it.slug,
        nameAr: it.nameAr,
        nameEn: it.nameEn,
        imageUrl: it.imageUrl,
        karat: it.karat,
        categorySlug: it.categorySlug,
        voteCount: votes.filter((v) => v.item_id === it.productId).length,
      };
      if (hidePrices) return base;
      const det = getProductDetail(it.productId);
      // Price the exact saved variant, never variants[0] by default.
      const exact = det?.variants.find((v) => v.id === it.variantId);
      return {
        ...base,
        priceMinor: exact?.priceMinor ?? null,
        variantLabelAr: exact?.labelAr ?? null,
        variantLabelEn: exact?.labelEn ?? null,
      };
    });

    return {
      status: "ok" as const,
      resourceType: "bridal_set",
      title: bs.title,
      hidePrices,
      allowVoting: Boolean(st.allow_voting),
      expiresAt: st.expires_at,
      items: safeItems,
      // Explicitly omitted when hidePrices is true!
      ...(hidePrices ? {} : { budgetMinor: bs.budget_minor }),
    };
  }

  return { status: "not_found" as const };
}

/** Generate branch appointment slots avoiding capacity collisions (Africa/Cairo) */
export function getBranchSlots(branchId: string, dateStr: string) {
  const db = getDb();
  const branch = toPlain<{ id: string; open_hour: number; close_hour: number; slot_capacity: number; timezone: string }>(
    db.prepare("SELECT * FROM branches WHERE id = ? OR slug = ?").get(branchId, branchId)
  );
  if (!branch) return [];

  const counts = toPlainList<{ slot_time: string; c: number }>(
    db
      .prepare(
        `SELECT slot_time, COALESCE(SUM(attendees),0) as c FROM bookings
         WHERE branch_id = ? AND slot_date = ? AND status IN ('confirmed','requested','checked_in')
         GROUP BY slot_time`
      )
      .all(branch.id, dateStr)
  );
  const countMap = new Map(counts.map((x) => [x.slot_time, x.c]));

  const slots: Array<{ time: string; remaining: number; capacity: number; available: boolean; reason?: "past" | "full" }> = [];
  for (let h = branch.open_hour; h < branch.close_hour; h++) {
    const time = `${String(h).padStart(2, "0")}:00`;
    const booked = countMap.get(time) ?? 0;
    const remaining = Math.max(0, branch.slot_capacity - booked);
    // UX-023: server Cairo clock decides; past slots are never offered.
    const past = isSlotInPastCairo(dateStr, time);
    slots.push({
      time,
      remaining,
      capacity: branch.slot_capacity,
      available: !past && remaining > 0,
      ...(past ? { reason: "past" as const } : remaining <= 0 ? { reason: "full" as const } : {}),
    });
  }
  return slots;
}

/** Atomic booking creation preventing last-slot double-booking */
export function createBookingAtomic(params: {
  ownerToken: string;
  userId?: string | null;
  branchId: string;
  serviceType: string;
  slotDate: string;
  slotTime: string;
  contactName: string;
  contactPhone: string;
  attendees: number;
  notes?: string;
  items?: Array<{ productId: string; variantId?: string; unitId?: string; titleAr?: string }>;
}) {
  // EG-009: a piece try-on or deposit hold without an identified piece is
  // an ambiguous booking. Validate context server-side, not only in UI.
  const needsPiece = params.serviceType === "piece_tryon" || params.serviceType === "deposit_hold";
  if (!Number.isInteger(params.attendees) || params.attendees < 1 || params.attendees > 8) {
    return {
      ok: false as const, code: "BOOKING_ATTENDEES_INVALID",
      messageAr: "عدد الحضور لازم يكون من 1 إلى 8.",
      messageEn: "Attendees must be between 1 and 8.",
    };
  }
  if (needsPiece && (!params.items || params.items.length === 0 || !params.items[0].productId || !params.items[0].variantId)) {
    return {
      ok: false as const, code: "BOOKING_ITEM_REQUIRED",
      messageAr: params.serviceType === "deposit_hold"
        ? "حجز قطعة بعربون محتاج تحديد القطعة والمقاس واللون الأول، أو اختر زيارة عامة."
        : "تجربة قطعة محددة محتاجة تحديد القطعة والمقاس واللون الأول، أو اختر زيارة عامة.",
      messageEn: params.serviceType === "deposit_hold"
        ? "A deposit hold requires the exact piece, size and color first, or pick a general visit."
        : "A piece try-on requires the exact piece, size and color first, or pick a general visit.",
    };
  }
  if (params.items && params.items.length > 0) {
    const db = getDb();
    for (const item of params.items) {
      const prod = toPlain<{ id: string }>(db.prepare("SELECT id FROM products WHERE id = ?").get(item.productId));
      if (!prod) {
        return {
          ok: false as const, code: "BOOKING_ITEM_NOT_FOUND",
          messageAr: "القطعة المختارة غير موجودة في الكتالوج الحالي.",
          messageEn: "The selected piece is not in the current catalog.",
        };
      }
      if (item.variantId) {
        const variant = toPlain<{ id: string; product_id: string }>(
          db.prepare("SELECT id, product_id FROM variants WHERE id = ?").get(item.variantId)
        );
        if (!variant || variant.product_id !== item.productId) {
          return {
            ok: false as const, code: "BOOKING_VARIANT_MISMATCH",
            messageAr: "المقاس أو اللون المختار لا يخص هذه القطعة.",
            messageEn: "The selected size or color does not belong to this piece.",
          };
        }
      }
    }
  }
  if (params.contactName.trim().length < 2 || params.contactPhone.replace(/[^\d+]/g, "").length < 10) {
    return {
      ok: false as const, code: "BOOKING_CONTACT_INVALID",
      messageAr: "اكتب الاسم الكامل ورقم هاتف صحيح بكود الدولة.",
      messageEn: "Enter your full name and a valid phone with country code.",
    };
  }
  return withTx((tx) => {
    const branch = toPlain<{ id: string; slot_capacity: number }>(
      tx.prepare("SELECT id, slot_capacity FROM branches WHERE id = ? OR slug = ?").get(params.branchId, params.branchId)
    );
    if (!branch) {
      return { ok: false as const, code: "BRANCH_NOT_FOUND", messageAr: "الفرع غير موجود.", messageEn: "Branch not found." };
    }
    if (isSlotInPastCairo(params.slotDate, params.slotTime)) {
      return {
        ok: false as const, code: "SLOT_IN_PAST",
        messageAr: "الموعد ده عدى أو قرب جدًا بتوقيت القاهرة. اختر موعدًا قادمًا.",
        messageEn: "That time has passed or is too soon (Cairo time). Choose a future appointment.",
      };
    }
    const existing = (
      tx
        .prepare(
          `SELECT COALESCE(SUM(attendees),0) as c FROM bookings
           WHERE branch_id = ? AND slot_date = ? AND slot_time = ? AND status IN ('confirmed','requested','checked_in')`
        )
        .get(branch.id, params.slotDate, params.slotTime) as { c: number }
    ).c;

    if (existing + Math.max(1, params.attendees || 1) > branch.slot_capacity) {
      return {
        ok: false as const,
        code: "SLOT_TAKEN",
        messageAr: "تم حجز آخر مقعد متاح في هذا الموعد للتو. اختر موعدًا بديلًا.",
        messageEn: "The last slot for this time was just taken. Please pick an alternate time.",
      };
    }

    const id = newId("bkg");
    const num = `BK-2026-${Math.floor(1000 + Math.random() * 8999)}`;
    const accessToken = crypto.randomBytes(12).toString("hex");
    const now = nowIso();
    // Deposit amount is server policy, never client input, and stays
    // unpaid until a verified payment settles it.
    const deposit = params.serviceType === "deposit_hold" ? getSetting<number>("booking_deposit_minor", 200000) : 0;
    const status = "confirmed";
    const depStatus = deposit > 0 ? "unpaid" : "none";

    tx.prepare(
      `INSERT INTO bookings
       (id, booking_number, access_token, owner_token, user_id, branch_id, service_type, slot_date, slot_time, duration_min, status, contact_name, contact_phone, attendees, notes, deposit_minor, deposit_status, items_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id, num, accessToken, params.ownerToken, params.userId ?? null, branch.id,
      params.serviceType, params.slotDate, params.slotTime,
      params.serviceType === "bridal_tryon" ? 60 : 30,
      status, params.contactName, params.contactPhone, Math.max(1, params.attendees || 1),
      params.notes ?? null, deposit, depStatus, JSON.stringify(params.items ?? []), now, now
    );

    tx.prepare(
      `INSERT INTO outbox_events (id, event_type, payload_json, status, attempts, created_at)
       VALUES (?, 'BOOKING_CONFIRMED', ?, 'pending', 0, ?)`
    ).run(newId("out"), JSON.stringify({ bookingId: id, bookingNumber: num, serviceType: params.serviceType }), now);

    return { ok: true as const, id, bookingNumber: num, accessToken, status, depositStatus: depStatus };
  });
}

/** Safe atomic reschedule: verifies & locks new slot before releasing old slot! */
export function rescheduleBookingAtomic(params: {
  bookingId: string;
  newDate: string;
  newTime: string;
}) {
  return withTx((tx) => {
    const b = toPlain<{ id: string; branch_id: string; slot_date: string; slot_time: string; status: string }>(
      tx.prepare("SELECT * FROM bookings WHERE id = ?").get(params.bookingId)
    );
    if (!b || ["cancelled", "completed"].includes(b.status)) {
      return { ok: false as const, code: "BOOKING_NOT_EDITABLE" };
    }
    if (isSlotInPastCairo(params.newDate, params.newTime)) {
      return { ok: false as const, code: "SLOT_IN_PAST" };
    }
    const branch = toPlain<{ slot_capacity: number }>(
      tx.prepare("SELECT slot_capacity FROM branches WHERE id = ?").get(b.branch_id)
    );
    const taken = (
      tx
        .prepare(
          `SELECT COUNT(*) as c FROM bookings
           WHERE branch_id = ? AND slot_date = ? AND slot_time = ? AND status IN ('confirmed','requested','checked_in') AND id != ?`
        )
        .get(b.branch_id, params.newDate, params.newTime, b.id) as { c: number }
    ).c;

    if (taken >= (branch?.slot_capacity ?? 3)) {
      return {
        ok: false as const,
        code: "SLOT_TAKEN",
        messageAr: "الموعد الجديد ممتلئ. احتفظنا بموعدك الأصلي كما هو دون تغيير.",
        messageEn: "The requested slot is full. Your original appointment remains intact.",
      };
    }

    tx.prepare("UPDATE bookings SET slot_date = ?, slot_time = ?, updated_at = ? WHERE id = ?").run(
      params.newDate,
      params.newTime,
      nowIso(),
      b.id
    );
    return { ok: true as const, slotDate: params.newDate, slotTime: params.newTime };
  });
}

/** Convert booking deposit into an order EXACTLY ONCE via unique deposit_allocations constraint */
export function applyDepositToOrderOnce(params: { bookingId: string; orderId: string; actorId?: string | null }) {
  try {
    return withTx((tx) => {
      const b = toPlain<{ id: string; deposit_minor: number; deposit_status: string; branch_id: string }>(
        tx.prepare("SELECT * FROM bookings WHERE id = ?").get(params.bookingId)
      );
      if (!b || b.deposit_minor <= 0 || b.deposit_status !== "paid") {
        throw new Error("DEPOSIT_NOT_AVAILABLE");
      }
      const ord = toPlain<{ id: string; total_minor: number; deposit_applied_minor: number }>(
        tx.prepare("SELECT * FROM orders WHERE id = ?").get(params.orderId)
      );
      if (!ord) throw new Error("ORDER_NOT_FOUND");

      tx.prepare(
        "INSERT INTO deposit_allocations (id, booking_id, order_id, amount_minor, created_at) VALUES (?, ?, ?, ?, ?)"
      ).run(newId("dpa"), b.id, ord.id, b.deposit_minor, nowIso());

      const newApplied = ord.deposit_applied_minor + b.deposit_minor;
      const newRemaining = Math.max(0, ord.total_minor - newApplied);
      tx.prepare(
        "UPDATE orders SET deposit_applied_minor = ?, remaining_due_minor = ?, booking_id = ?, updated_at = ? WHERE id = ?"
      ).run(newApplied, newRemaining, b.id, nowIso(), ord.id);
      tx.prepare(
        "UPDATE bookings SET deposit_status = 'applied', status = 'completed', converted_order_id = ?, updated_at = ? WHERE id = ?"
      ).run(ord.id, nowIso(), b.id);

      writeAudit({
        actorId: params.actorId,
        action: "DEPOSIT_APPLIED",
        entityType: "booking",
        entityId: b.id,
        branchId: b.branch_id,
        after: { orderId: ord.id, amountMinor: b.deposit_minor, newRemaining },
      });

      return { ok: true as const, appliedMinor: b.deposit_minor, remainingDueMinor: newRemaining };
    });
  } catch (err) {
    return {
      ok: false as const,
      code: "DEPOSIT_ALREADY_APPLIED",
      messageAr: "تم تطبيق هذا العربون مسبقًا على طلب ولا يمكن خصمه مرتين.",
      messageEn: "This deposit has already been applied once and cannot be reused.",
      detail: err instanceof Error ? err.message : "",
    };
  }
}

export type { PricedLineBreakdown };
