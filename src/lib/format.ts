/**
 * Safe Formatting Helpers — Tabular numbers, isolated bdi values, Cairo timezone.
 */

export type Locale = "ar" | "en";
/** Egypt is the only market. DB market_code stays internal ('eg'). */
export type MarketCode = "eg";
export type CurrencyCode = "EGP";

export interface MarketConfig {
  code: MarketCode;
  currency: CurrencyCode;
  minorDigits: number;
  symbolAr: string;
  symbolEn: string;
  timezone: string;
  nameAr: string;
  nameEn: string;
  shippingEnabled: boolean;
  countryDial: string;
}

export const EGYPT_MARKET: MarketConfig = {
  code: "eg",
  currency: "EGP",
  minorDigits: 2,
  symbolAr: "ج.م",
  symbolEn: "EGP",
  timezone: "Africa/Cairo",
  nameAr: "مصر",
  nameEn: "Egypt",
  shippingEnabled: true,
  countryDial: "+20",
};

export const MARKETS: Record<MarketCode, MarketConfig> = { eg: EGYPT_MARKET };

export function isEgyptMarketCode(code?: string | null): code is MarketCode {
  return code === "eg";
}

/** Always Egypt; route guards reject any non-'eg' market segment with 404. */
export function getMarket(code?: string): MarketConfig {
  void code;
  return EGYPT_MARKET;
}

export function getLocale(loc?: string): Locale {
  return loc === "en" ? "en" : "ar";
}

/** Format integer minor units (piasters) into an EGP display string */
export function formatMoney(
  minor: number,
  locale: Locale = "ar",
  currency: CurrencyCode = "EGP",
  showDecimals = false
): string {
  void currency;
  const major = minor / 100;
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : Math.abs(major - Math.round(major)) > 0.001 ? 2 : 0,
  }).format(major);
  const symbol = locale === "ar" ? "ج.م" : "EGP";
  return locale === "ar" ? `${formatted} ${symbol}` : `${symbol} ${formatted}`;
}

/** Format integer milligrams (1000 = 1.00g) into display grams */
export function formatGrams(microGrams: number, locale: Locale = "ar"): string {
  const g = microGrams / 1000;
  const formatted = g.toFixed(2).replace(/\.00$/, "");
  return locale === "ar" ? `${formatted} جم` : `${formatted} g`;
}

/** Format UTC ISO timestamp in branch/market timezone (Africa/Cairo by default) */
export function formatMarketTime(
  isoUtc: string,
  locale: Locale = "ar",
  timezone = "Africa/Cairo",
  includeDate = true
): string {
  try {
    const dt = new Date(isoUtc);
    const opts: Intl.DateTimeFormatOptions = includeDate
      ? {
          timeZone: timezone,
          year: "numeric",
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        }
      : {
          timeZone: timezone,
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        };
    return new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", opts).format(dt);
  } catch {
    return isoUtc;
  }
}

export function isBranchOpenNow(openHour: number, closeHour: number, timezone = "Africa/Cairo"): boolean {
  try {
    const hourStr = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      hour: "2-digit",
      hour12: false,
    }).format(new Date());
    const hour = Number(hourStr);
    return hour >= openHour && hour < closeHour;
  } catch {
    return true;
  }
}

export function getCairoDateString(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
