/**
 * Gold price provider abstraction.
 * Prices are EGP per gram in minor units (piastres).
 * sell = price the shop sells to the customer (higher).
 * buy  = price the shop buys from the customer (lower).
 */
export interface KaratPrice {
  karat: 14 | 18 | 21 | 22 | 24;
  sellMinor: number;
  buyMinor: number;
}

export interface GoldPriceSnapshot {
  source: string;
  sourceUrl: string;
  attributionAr: string;
  attributionEn: string;
  currency: "EGP";
  /** Provider check timestamp (ISO UTC), never replaced by fetch time. */
  checkedAt: string;
  priceChangedAt: string | null;
  karats: KaratPrice[];
  goldPound: { sellMinor: number; buyMinor: number };
  session21k: { openMinor: number; highMinor: number; lowMinor: number } | null;
}

export interface GoldPriceProvider {
  readonly name: string;
  fetchLatest(): Promise<GoldPriceSnapshot>;
}

export function validateSnapshot(s: GoldPriceSnapshot): string[] {
  const errors: string[] = [];
  if (s.currency !== "EGP") errors.push("currency must be EGP");
  const checked = new Date(s.checkedAt).getTime();
  if (Number.isNaN(checked)) errors.push("checkedAt is not a valid timestamp");
  if (checked > Date.now() + 5 * 60_000) errors.push("checkedAt is in the future");
  for (const karat of [14, 18, 21, 22, 24] as const) {
    const row = s.karats.find((k) => k.karat === karat);
    if (!row) {
      errors.push(`missing karat ${karat}`);
      continue;
    }
    if (!Number.isInteger(row.sellMinor) || !Number.isInteger(row.buyMinor)) {
      errors.push(`karat ${karat} prices must be integer minor units`);
    }
    if (row.sellMinor <= 0 || row.buyMinor <= 0) errors.push(`karat ${karat} price must be positive`);
    if (row.buyMinor > row.sellMinor) errors.push(`karat ${karat} buy exceeds sell`);
    // Sanity band: Egyptian gram prices are thousands of EGP, not tens or millions.
    if (row.sellMinor < 100_000 || row.sellMinor > 5_000_000) {
      errors.push(`karat ${karat} price outside sanity band`);
    }
  }
  const k21 = s.karats.find((k) => k.karat === 21);
  const k24 = s.karats.find((k) => k.karat === 24);
  if (k21 && k24 && k24.sellMinor <= k21.sellMinor) errors.push("24k must exceed 21k");
  if (s.goldPound.sellMinor <= 0 || s.goldPound.buyMinor > s.goldPound.sellMinor) {
    errors.push("gold pound price invalid");
  }
  return errors;
}
