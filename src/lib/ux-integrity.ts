/**
 * Shared UX-integrity rules for Deep UX Audit v1, path A.
 *
 * This module is deliberately pure (no DB / React imports) so the same
 * eligibility, pair-size, Cairo-slot and query-preservation rules can be
 * used by client surfaces, API routes and the domain service, and can be
 * unit-tested without a database.
 */

export type AvailabilityState = "in_stock" | "transfer" | "made_to_order" | "out_of_stock";

/** UX-002/006: one eligibility rule for QuickView, PDP, cart and quote. */
export function isPurchasableAvailability(state: string | null | undefined): boolean {
  return state === "in_stock" || state === "made_to_order";
}

export function availabilityBlockReason(
  state: string | null | undefined,
  locale: "ar" | "en"
): string | null {
  if (isPurchasableAvailability(state)) return null;
  if (state === "transfer") {
    return locale === "ar"
      ? "القطعة دي محتاجة تأكيد نقلها لفرع السيوف قبل الشراء، فمش هينفع تضيفها للسلة دلوقتي."
      : "This piece requires confirmed transfer to El-Seyouf before purchase, so it cannot be added to the bag yet.";
  }
  return locale === "ar"
    ? "القطعة دي نفدت مؤقتًا. تقدر تحفظها أو تطلب تنبيه توفر."
    : "This piece is temporarily sold out. Save it or request an availability alert.";
}

/** Normalize Arabic-Indic and Eastern Arabic digits plus decimal marks. */
export function normalizeNumericInput(value: unknown): string {
  return String(value ?? "")
    .trim()
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/٫/g, ".")
    .replace(/٬/g, "")
    .replace(/,/g, ".");
}

/**
 * UX-003: exact pair-band sizes. The showroom size guide lists Egyptian
 * ring sizes 14–22; half sizes inside that range are accepted, anything
 * else (abc, empty, 0, out of range, quarter steps) is rejected instead
 * of being coerced.
 */
export const PAIR_SIZE_MIN = 14;
export const PAIR_SIZE_MAX = 22;

export function parsePairSize(value: unknown): number | null {
  const text = normalizeNumericInput(value);
  if (!/^\d+(?:\.\d+)?$/.test(text)) return null;
  const n = Number(text);
  if (!Number.isFinite(n) || n < PAIR_SIZE_MIN || n > PAIR_SIZE_MAX) return null;
  if (!Number.isInteger(n * 2)) return null;
  return n;
}

export interface PairCustomization {
  sizeHis: number;
  sizeHer: number;
  engraveHis: string;
  engraveHer: string;
}

export type PairValidation =
  | { ok: true; value: PairCustomization }
  | { ok: false; field: "sizeHis" | "sizeHer" | "engraveHis" | "engraveHer"; messageAr: string; messageEn: string };

function graphemeLength(text: string): number {
  try {
    return [...new Intl.Segmenter("ar", { granularity: "grapheme" }).segment(text)].length;
  } catch {
    return [...text].length;
  }
}

export function validatePairCustomization(options: Record<string, unknown> | null | undefined): PairValidation {
  const opts = options ?? {};
  const sizeHis = parsePairSize(opts.sizeHis);
  if (sizeHis === null) {
    return {
      ok: false, field: "sizeHis",
      messageAr: `حدد مقاس الدبلة الأولى برقم صحيح أو نص مقاس بين ${PAIR_SIZE_MIN} و${PAIR_SIZE_MAX} قبل الإضافة.`,
      messageEn: `Choose the first band size (whole or half size, ${PAIR_SIZE_MIN}–${PAIR_SIZE_MAX}) before adding.`,
    };
  }
  const sizeHer = parsePairSize(opts.sizeHer);
  if (sizeHer === null) {
    return {
      ok: false, field: "sizeHer",
      messageAr: `حدد مقاس الدبلة الثانية برقم صحيح أو نص مقاس بين ${PAIR_SIZE_MIN} و${PAIR_SIZE_MAX} قبل الإضافة.`,
      messageEn: `Choose the second band size (whole or half size, ${PAIR_SIZE_MIN}–${PAIR_SIZE_MAX}) before adding.`,
    };
  }
  const engraveHis = String(opts.engraveHis ?? "").trim();
  const engraveHer = String(opts.engraveHer ?? "").trim();
  if (graphemeLength(engraveHis) > 16) {
    return { ok: false, field: "engraveHis", messageAr: "نقش الدبلة الأولى أطول من 16 حرفًا.", messageEn: "First band engraving exceeds 16 characters." };
  }
  if (graphemeLength(engraveHer) > 16) {
    return { ok: false, field: "engraveHer", messageAr: "نقش الدبلة الثانية أطول من 16 حرفًا.", messageEn: "Second band engraving exceeds 16 characters." };
  }
  return { ok: true, value: { sizeHis, sizeHer, engraveHis, engraveHer } };
}

/** Human summary of a stored customization, used by cart/drawer/checkout. */
export function pairCustomizationLines(
  options: Record<string, unknown> | null | undefined,
  locale: "ar" | "en"
): string[] {
  const v = validatePairCustomization(options);
  if (!v.ok) {
    return [locale === "ar" ? "المقاسات غير مكتملة — عدّلها قبل مراجعة الطلب." : "Sizes are incomplete — edit them before review."];
  }
  const { sizeHis, sizeHer, engraveHis, engraveHer } = v.value;
  const lines = locale === "ar"
    ? [`الدبلة الأولى: مقاس ${sizeHis}${engraveHis ? ` • نقش «${engraveHis}»` : " • بدون نقش"}`,
       `الدبلة الثانية: مقاس ${sizeHer}${engraveHer ? ` • نقش «${engraveHer}»` : " • بدون نقش"}`]
    : [`Band 1: size ${sizeHis}${engraveHis ? ` • engraving “${engraveHis}”` : " • no engraving"}`,
       `Band 2: size ${sizeHer}${engraveHer ? ` • engraving “${engraveHer}”` : " • no engraving"}`];
  return lines;
}

/**
 * UX-001/079/080: query keys that carry customer selection/context and
 * must survive locale switch, refresh, back and sharing. Anything else
 * (free text, PII) is intentionally not propagated by the locale switch.
 */
export const PRESERVED_QUERY_KEYS = [
  "variantId", "unitId", "service", "productId", "qty", "buyNow",
  "q", "category", "size", "color", "karat", "min", "max", "sort", "page",
  "branch", "availability", "style", "sizeHis", "sizeHer", "engraveHis", "engraveHer", "returnTo",
] as const;

export function preservedQueryString(search: string | URLSearchParams): string {
  const params = typeof search === "string" ? new URLSearchParams(search) : search;
  const out = new URLSearchParams();
  for (const key of PRESERVED_QUERY_KEYS) {
    const value = params.get(key);
    if (value) out.set(key, value);
  }
  const qs = out.toString();
  return qs ? `?${qs}` : "";
}

/** Cairo wall-clock parts for a given instant (server clock authority). */
export function cairoParts(now: Date): { date: string; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
  };
}

/**
 * UX-023: a slot is bookable only in the future in Cairo time. A small
 * lead time keeps a slot that starts in a couple of minutes from being
 * sold as if the customer could already be at the branch.
 */
export const BOOKING_LEAD_MINUTES = 30;

export function isSlotInPastCairo(slotDate: string, slotTime: string, now = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(slotDate) || !/^\d{2}:\d{2}$/.test(slotTime)) return true;
  const cairo = cairoParts(now);
  if (slotDate < cairo.date) return true;
  if (slotDate > cairo.date) return false;
  const [h, m] = slotTime.split(":").map(Number);
  return h * 60 + m <= cairo.minutes + BOOKING_LEAD_MINUTES;
}

/** Next Cairo date (YYYY-MM-DD) strictly after the given date string. */
export function nextDateString(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export type CouponStatus = "none" | "checking" | "applied" | "rejected" | "expired" | "not_eligible";

export function couponStatusMessage(status: CouponStatus, locale: "ar" | "en", code?: string | null): string {
  const c = code ? ` ${code}` : "";
  switch (status) {
    case "checking":
      return locale === "ar" ? "جار التحقق من الكوبون..." : "Checking coupon...";
    case "applied":
      return locale === "ar"
        ? `تم تطبيق كوبون${c} على المصنعية فقط.`
        : `Coupon${c} applied to workmanship only.`;
    case "expired":
      return locale === "ar"
        ? `الكوبون${c} منتهي الصلاحية، وإجمالي الطلب لم يتغير.`
        : `Coupon${c} has expired; your total is unchanged.`;
    case "not_eligible":
      return locale === "ar"
        ? `الكوبون${c} غير صالح للقطع دي، وإجمالي الطلب لم يتغير.`
        : `Coupon${c} is not valid for these items; your total is unchanged.`;
    case "rejected":
      return locale === "ar"
        ? `الكوبون${c} غير صالح، وإجمالي الطلب لم يتغير.`
        : `Coupon${c} is not valid; your total is unchanged.`;
    default:
      return "";
  }
}

/* ------------------------------------------------------------------ */
/* Deep UX remaining gaps: PDP alternatives, compare identity,        */
/* multi-tab conflicts, share preview, price-alert threshold,         */
/* size-guide return. Pure helpers so client, server and tests agree. */
/* ------------------------------------------------------------------ */

export interface AlternativeCandidate {
  id: string;
  categorySlug: string;
  sizeValue?: number | null;
  lengthCm?: number | null;
  karat: number;
  priceMinor: number;
  availabilityState: string;
}

export interface AlternativeRef {
  productId: string;
  categorySlug: string;
  sizeValue?: number | null;
  lengthCm?: number | null;
  karat: number;
  priceMinor: number;
}

export type AlternativeMatch = "exact" | "same_size_over_cap" | "same_category" | "complement";

export const COMPLEMENT_CATEGORIES: Record<string, string[]> = {
  rings: ["bands", "earrings", "necklaces"],
  bands: ["rings", "earrings", "necklaces"],
  necklaces: ["pendants", "earrings", "bracelets"],
  pendants: ["necklaces", "earrings"],
  bracelets: ["bangles", "earrings", "necklaces"],
  bangles: ["bracelets", "earrings"],
  earrings: ["necklaces", "rings", "bracelets"],
  anklets: ["bracelets", "earrings"],
  sets: ["bands", "rings"],
  bars: ["coins"],
  coins: ["bars"],
};

function dimensionMatches(ref: AlternativeRef, item: AlternativeCandidate): boolean {
  if (ref.sizeValue !== null && ref.sizeValue !== undefined) {
    return item.sizeValue !== null && item.sizeValue !== undefined && item.sizeValue === ref.sizeValue;
  }
  if (ref.lengthCm !== null && ref.lengthCm !== undefined) {
    return item.lengthCm !== null && item.lengthCm !== undefined && Math.abs(item.lengthCm - ref.lengthCm) < 0.01;
  }
  return true; // neither side is sized: dimension cannot disqualify
}

/**
 * UX-014: alternatives are the same job first — same category, same
 * size/length, at or under the current piece's price (the cap) — then
 * same size over the cap (labelled, never passed off as within cap),
 * then same category. Complements are a separate list under their own
 * heading; a coin or bangle never masquerades as a ring alternative.
 */
export function splitPdpAlternatives<T extends AlternativeCandidate>(
  pool: T[],
  ref: AlternativeRef,
  limit = 4
): { alternatives: Array<T & { match: AlternativeMatch }>; complements: Array<T & { match: AlternativeMatch }> } {
  const usable = pool.filter((i) => i.id !== ref.productId && i.availabilityState === "in_stock");
  const tier = (item: T): number => {
    const dim = dimensionMatches(ref, item);
    const withinCap = item.priceMinor <= ref.priceMinor;
    if (dim && withinCap) return 0;
    if (dim) return 1;
    if (withinCap) return 2;
    return 3;
  };
  const byTier = (a: T, b: T) =>
    tier(a) - tier(b) ||
    Number(b.karat === ref.karat) - Number(a.karat === ref.karat) ||
    Math.abs(a.priceMinor - ref.priceMinor) - Math.abs(b.priceMinor - ref.priceMinor);
  const matchOf = (item: T): AlternativeMatch =>
    tier(item) === 0 ? "exact" : tier(item) === 1 ? "same_size_over_cap" : "same_category";

  const alternatives = usable
    .filter((i) => i.categorySlug === ref.categorySlug)
    .sort(byTier)
    .slice(0, limit)
    .map((i) => ({ ...i, match: matchOf(i) }));

  const complementCats = COMPLEMENT_CATEGORIES[ref.categorySlug] ?? [];
  const complements = usable
    .filter((i) => complementCats.includes(i.categorySlug))
    .sort(
      (a, b) =>
        complementCats.indexOf(a.categorySlug) - complementCats.indexOf(b.categorySlug) ||
        Number(b.priceMinor <= ref.priceMinor) - Number(a.priceMinor <= ref.priceMinor) ||
        Math.abs(a.priceMinor - ref.priceMinor) - Math.abs(b.priceMinor - ref.priceMinor)
    )
    .slice(0, limit)
    .map((i) => ({ ...i, match: "complement" as AlternativeMatch }));

  return { alternatives, complements };
}

/** Compare identity: the exact variant chosen at add time travels with
 *  the entry. Legacy storage was a bare product-id string array. */
export interface CompareEntry {
  productId: string;
  variantId?: string;
  variantLabelAr?: string;
  variantLabelEn?: string;
  addedAt?: string;
}

export function parseCompareEntries(raw: unknown): CompareEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: CompareEntry[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    const normalized: CompareEntry | null =
      typeof entry === "string" && entry.length > 0
        ? { productId: entry }
        : entry && typeof entry === "object" && typeof (entry as CompareEntry).productId === "string"
          ? {
              productId: (entry as CompareEntry).productId,
              variantId: typeof (entry as CompareEntry).variantId === "string" ? (entry as CompareEntry).variantId : undefined,
              variantLabelAr: typeof (entry as CompareEntry).variantLabelAr === "string" ? (entry as CompareEntry).variantLabelAr : undefined,
              variantLabelEn: typeof (entry as CompareEntry).variantLabelEn === "string" ? (entry as CompareEntry).variantLabelEn : undefined,
              addedAt: typeof (entry as CompareEntry).addedAt === "string" ? (entry as CompareEntry).addedAt : undefined,
            }
          : null;
    if (!normalized || seen.has(normalized.productId)) continue;
    seen.add(normalized.productId);
    out.push(normalized);
    if (out.length >= 4) break;
  }
  return out;
}

/** UX-076: classify a cross-tab storage change so the customer is told,
 *  never silently swapped. Returns null when nothing material changed. */
export type MultiTabSurface = "wishlist" | "compare" | "cart";
export function multiTabConflict(
  surface: MultiTabSurface,
  oldValue: string | null,
  newValue: string | null
): { surface: MultiTabSurface; messageAr: string; messageEn: string } | null {
  if (oldValue === newValue) return null;
  const names: Record<MultiTabSurface, [string, string]> = {
    wishlist: ["المفضلة", "wishlist"],
    compare: ["المقارنة", "comparison"],
    cart: ["السلة", "bag"],
  };
  const [ar, en] = names[surface];
  return {
    surface,
    messageAr: `اتغيّرت ${ar} في تبويب تاني، فحدّثنا العرض هنا. راجع اختيارك والسعر قبل إتمام الشراء.`,
    messageEn: `Your ${en} changed in another tab, so this view was refreshed. Review your selection and price before checkout.`,
  };
}

/** UX-031: what a share guest will see, with prices/budget physically
 *  absent from the preview payload when hidden (not just unrendered). */
export interface SharePreviewItem {
  productId: string;
  nameAr: string;
  nameEn: string;
  imageUrl: string;
  karat: number;
  priceMinor?: number;
}
export function buildSharePreview(
  items: SharePreviewItem[],
  opts: { hidePrices: boolean; budgetMinor: number; allowVoting: boolean; expiresInDays: number }
): { items: SharePreviewItem[]; budgetMinor?: number; allowVoting: boolean; expiresInDays: number; hidePrices: boolean } {
  const days = [1, 7, 30].includes(opts.expiresInDays) ? opts.expiresInDays : 7;
  return {
    items: items.map((i) =>
      opts.hidePrices
        ? { productId: i.productId, nameAr: i.nameAr, nameEn: i.nameEn, imageUrl: i.imageUrl, karat: i.karat }
        : { ...i }
    ),
    ...(opts.hidePrices ? {} : { budgetMinor: opts.budgetMinor }),
    allowVoting: opts.allowVoting,
    expiresInDays: days,
    hidePrices: opts.hidePrices,
  };
}

export function normalizeShareExpiryDays(value: unknown): number {
  const n = Number(value);
  return [1, 7, 30].includes(n) ? n : 7;
}

/**
 * UX-038: a price/budget watch threshold is a positive EGP amount with
 * at most piasters precision, Arabic digits accepted, junk rejected.
 * Returns minor units or null; never coerces abc/0/negative to a watch.
 */
export function parseAlertThresholdMinor(raw: string): number | null {
  const cleaned = normalizeNumericInput(String(raw ?? "").replace(/[٬,]/g, "")).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const egp = Number(cleaned);
  if (!Number.isFinite(egp) || egp <= 0 || egp > 100_000_000) return null;
  return Math.round(egp * 100);
}

/**
 * UX-020/079: a size-guide (or help) return target is honoured only when
 * it is a same-site product path under the current locale base, so the
 * exact variant in the URL survives and no open redirect is possible.
 */
export function safeProductReturnTo(returnTo: string | null | undefined, base: string): string | null {
  if (!returnTo) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(returnTo);
  } catch {
    return null;
  }
  if (!decoded.startsWith(`${base}/products/`)) return null;
  if (/^\/\//.test(decoded) || decoded.includes("\\") || /[\u0000-\u001f]/.test(decoded)) return null;
  return decoded;
}
