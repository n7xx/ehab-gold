import type { GoldPriceProvider, GoldPriceSnapshot, KaratPrice } from "./gold-provider";
import { validateSnapshot } from "./gold-provider";

/**
 * Gramaty Egyptian gold market API (https://gramaty.app/api).
 * Free, no key, CC BY 4.0 with attribution. Updated every minute in
 * market hours (11:00-23:59 Africa/Cairo). Server-side only, at most
 * one request per minute.
 *
 * Gramaty naming: buy = customer pays the shop (higher),
 *                 sell = shop pays the customer (lower).
 * Our naming is the shop perspective, so the fields swap here.
 */
const ENDPOINT = "https://api.gramaty.app/v1/latest.json";

interface GramatyResponse {
  checked_at: string;
  price_changed_at: string | null;
  currency: string;
  prices: Record<string, { buy: number; sell: number }>;
  session_21k: { open: number | null; high: number | null; low: number | null } | null;
  attribution: { text_ar: string; text_en: string; url: string };
}

export class GramatyProvider implements GoldPriceProvider {
  readonly name = "gramaty";

  async fetchLatest(): Promise<GoldPriceSnapshot> {
    const res = await fetch(ENDPOINT, {
      headers: { "User-Agent": "ehab-gold/1.0 (+https://ehab-gold.vercel.app)" },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Gramaty HTTP ${res.status}`);
    const data = (await res.json()) as GramatyResponse;
    if (data.currency !== "EGP" || !data.prices?.["21"]) {
      throw new Error("Gramaty response shape unexpected");
    }
    const karats: KaratPrice[] = ([14, 18, 21, 22, 24] as const).map((karat) => {
      const row = data.prices[String(karat)];
      if (!row) throw new Error(`Gramaty missing karat ${karat}`);
      return {
        karat,
        sellMinor: Math.round(row.buy * 100),
        buyMinor: Math.round(row.sell * 100),
      };
    });
    const pound = data.prices["gold_pound"];
    const session = data.session_21k;
    const snapshot: GoldPriceSnapshot = {
      source: "gramaty",
      sourceUrl: data.attribution?.url || "https://gramaty.app/prices",
      attributionAr: data.attribution?.text_ar || "المصدر: جراماتي (gramaty.app)",
      attributionEn: data.attribution?.text_en || "Source: Gramaty (gramaty.app)",
      currency: "EGP",
      checkedAt: data.checked_at,
      priceChangedAt: data.price_changed_at ?? null,
      karats,
      goldPound: {
        sellMinor: Math.round((pound?.buy ?? 0) * 100),
        buyMinor: Math.round((pound?.sell ?? 0) * 100),
      },
      session21k:
        session && session.open != null && session.high != null && session.low != null
          ? {
              openMinor: Math.round(session.open * 100),
              highMinor: Math.round(session.high * 100),
              lowMinor: Math.round(session.low * 100),
            }
          : null,
    };
    const errors = validateSnapshot(snapshot);
    if (errors.length) throw new Error(`Gramaty validation failed: ${errors.join("; ")}`);
    return snapshot;
  }
}
