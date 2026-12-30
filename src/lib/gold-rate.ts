/**
 * Pure gold-rate freshness/source rules (Egypt only, EGP).
 * Shared by the server service layer, price refresh and display code so a
 * demo placeholder can never be presented or quoted as a real market rate.
 */

export type GoldRateStatus = "live" | "stale" | "paused" | "demo";

/** Sources whose snapshots are real Egyptian market prices. */
export const REAL_RATE_SOURCES = ["gramaty", "manual-admin"] as const;

export const SANDBOX_RATE_SOURCE = "sandbox-fixture";

/** Gramaty market hours (Africa/Cairo). Outside them checked_at stops advancing. */
export const GOLD_MARKET_HOURS_AR = "يوميًا 11 صباحًا – 11:59 مساءً بتوقيت القاهرة";
export const GOLD_MARKET_HOURS_EN = "Daily 11:00 AM – 11:59 PM Cairo time";

/** A live Gramaty rate older than this triggers a refresh attempt. */
export const RATE_REFRESH_AFTER_MS = 3 * 60_000;
/** Minimum spacing between provider attempts (Gramaty allows 1 request/minute). */
export const RATE_REFRESH_THROTTLE_MS = 55_000;

export interface RateLike {
  source_name: string;
  status: GoldRateStatus;
  recorded_at: string;
}

export interface GoldPriceSourceMeta {
  source?: string;
  sourceUrl?: string;
  attributionAr?: string;
  attributionEn?: string;
  /** Provider check timestamp (ISO UTC). */
  checkedAt?: string;
  /** When the price itself last changed (ISO UTC), if the source provides it. */
  priceChangedAt?: string | null;
  /** When we last fetched from the provider (ISO UTC); throttles retries. */
  fetchedAt?: string;
  session21k?: { openMinor: number; highMinor: number; lowMinor: number } | null;
}

export function isRealRateSource(sourceName: string | null | undefined): boolean {
  return sourceName === "gramaty" || sourceName === "manual-admin";
}

export function isSandboxRateSource(sourceName: string | null | undefined): boolean {
  return sourceName === SANDBOX_RATE_SOURCE;
}

/**
 * True only for a real market snapshot (Gramaty or an approved manual rate).
 * Demo placeholders and the sandbox fixture are not real market prices.
 */
export function isRealGoldRate(rate: RateLike): boolean {
  return isRealRateSource(rate.source_name) && rate.status !== "demo";
}

/** Numbers may be shown for a real rate (even stale/paused, labelled) or the labelled sandbox fixture. */
export function rateNumbersDisplayable(rate: RateLike): boolean {
  return isRealGoldRate(rate) || isSandboxRateSource(rate.source_name);
}

/** None of the current sources publish a global ounce price; never invent one. */
export function rateProvidesOunce(sourceName: string | null | undefined): boolean {
  void sourceName;
  return false;
}

export function rateAgeMs(rate: RateLike, now = Date.now()): number {
  const t = new Date(rate.recorded_at).getTime();
  return Number.isNaN(t) ? Number.POSITIVE_INFINITY : now - t;
}

/**
 * Whether a read path should try to pull a fresher price before serving:
 * demo placeholder, stale real rate, or a live Gramaty rate whose last
 * provider check is more than a few minutes old. A fresh approved manual
 * rate is left alone until it goes stale; a paused rate is not auto-refreshed.
 */
export function shouldRefreshRate(
  rate: RateLike,
  meta?: GoldPriceSourceMeta | null,
  now = Date.now(),
): boolean {
  if (isSandboxRateSource(rate.source_name)) return false;
  if (rate.status === "paused") return false;
  if (rate.status === "demo" || !isRealRateSource(rate.source_name)) return true;
  if (rate.status === "stale") return true;
  if (rate.source_name === "gramaty") {
    const checkedAt = meta?.checkedAt ? new Date(meta.checkedAt).getTime() : NaN;
    const lastCheck = Number.isNaN(checkedAt) ? new Date(rate.recorded_at).getTime() : checkedAt;
    if (Number.isNaN(lastCheck) || now - lastCheck > RATE_REFRESH_AFTER_MS) return true;
  }
  return false;
}

/** Persisted throttle: another instance fetched very recently, do not refetch. */
export function refreshThrottledByMeta(
  meta?: GoldPriceSourceMeta | null,
  now = Date.now(),
): boolean {
  if (!meta?.fetchedAt) return false;
  const fetched = new Date(meta.fetchedAt).getTime();
  return !Number.isNaN(fetched) && now - fetched < RATE_REFRESH_THROTTLE_MS;
}

export type RateFreshness = "live" | "stale" | "paused" | "demo" | "sandbox";

export function rateFreshness(rate: RateLike): RateFreshness {
  if (isSandboxRateSource(rate.source_name)) return "sandbox";
  if (!isRealGoldRate(rate)) return "demo";
  return rate.status === "live" ? "live" : rate.status;
}
