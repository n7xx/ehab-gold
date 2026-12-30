// Privacy-safe analytics event layer (Audit v2 CV-E01..E12, CV-X01..X05).
// Events are queued locally (window.dataLayer) only after explicit consent;
// nothing is sent to an external provider by this module. Personal data keys
// are stripped before queueing.
export type AnalyticsEvent =
  | "view_item_list" | "search" | "filter" | "view_item" | "select_variant"
  | "add_to_cart" | "wishlist" | "begin_checkout" | "payment_result"
  | "purchase" | "service" | "bridal_complete" | "price_view"
  | "price_to_product" | "calculator" | "booking" | "alert";

const PII_KEYS = /name|phone|email|address|query|budget|weight|token|password/i;

export function sanitizeProps(props: Record<string, unknown> = {}): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(props)) {
    if (PII_KEYS.test(k)) continue;
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") out[k] = v;
  }
  return out;
}

export function hasAnalyticsConsent(storage?: Pick<Storage, "getItem">): boolean {
  try {
    const s = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
    return s?.getItem("eg_analytics_consent") === "granted";
  } catch { return false; }
}

export function trackEvent(event: AnalyticsEvent, props: Record<string, unknown> = {}): boolean {
  if (typeof window === "undefined" || !hasAnalyticsConsent()) return false;
  const w = window as unknown as { dataLayer?: Record<string, unknown>[] };
  w.dataLayer = w.dataLayer ?? [];
  w.dataLayer.push({ event, ...sanitizeProps(props) });
  return true;
}
