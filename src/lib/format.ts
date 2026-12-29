/**
 * Safe Formatting Helpers — Tabular numbers, isolated bdi values, Cairo timezone.
 */

export type Locale = "ar" | "en";
export type MarketCode = "eg" | "sa";

export interface MarketConfig {
  code: MarketCode;
  currency: "EGP" | "SAR";
  minorDigits: number;
  symbolAr: string;
  symbolEn: string;
  timezone: string;
  nameAr: string;
  nameEn: string;
  shippingEnabled: boolean;
  demoOnly: boolean;
  rateMultiplierFromEgp: number; // used strictly for demo preview market switching
  countryDial: string;
}

export const MARKETS: Record<MarketCode, MarketConfig> = {
  eg: {
    code: "eg",
    currency: "EGP",
    minorDigits: 2,
    symbolAr: "ج.م",
    symbolEn: "EGP",
    timezone: "Africa/Cairo",
    nameAr: "مصر",
    nameEn: "Egypt",
    shippingEnabled: true,
    demoOnly: false,
    rateMultiplierFromEgp: 1,
    countryDial: "+20",
  },
  sa: {
    code: "sa",
    currency: "SAR",
    minorDigits: 2,
    symbolAr: "ر.س",
    symbolEn: "SAR",
    timezone: "Asia/Riyadh",
    nameAr: "السعودية (معاينة توسّع)",
    nameEn: "Saudi Arabia (Expansion Preview)",
    shippingEnabled: false,
    demoOnly: true,
    rateMultiplierFromEgp: 0.075,
    countryDial: "+966",
  },
};

export function getMarket(code?: string): MarketConfig {
  return code === "sa" ? MARKETS.sa : MARKETS.eg;
}

export function getLocale(loc?: string): Locale {
  return loc === "en" ? "en" : "ar";
}

/** Format integer minor units (piasters/halalas) into display currency string */
export function formatMoney(
  minor: number,
  locale: Locale = "ar",
  currency: "EGP" | "SAR" = "EGP",
  showDecimals = false
): string {
  const major = minor / 100;
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : Math.abs(major - Math.round(major)) > 0.001 ? 2 : 0,
  }).format(major);
  const symbol = currency === "SAR" ? (locale === "ar" ? "ر.س" : "SAR") : locale === "ar" ? "ج.م" : "EGP";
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
