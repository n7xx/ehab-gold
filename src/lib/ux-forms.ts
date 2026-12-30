import { normalizeDigits, parseDecimalInput } from "./arabic";

/** UX-055/068/069/088: shared, locale-neutral form validation helpers.
 *  No silent coercion: invalid text stays invalid, Arabic-Indic numerals are
 *  accepted explicitly, and amounts are handled in integer minor units. */

export const KARAT_OPTIONS = [24, 21, 18, 14] as const;

/** Normalize an Egyptian or international phone to +<digits>, or null. */
export function normalizePhone(raw: string): string | null {
  const cleaned = normalizeDigits(raw).replace(/[\s\-()]/g, "").trim();
  if (!cleaned) return null;
  if (/^01[0125]\d{8}$/.test(cleaned)) return `+20${cleaned.slice(1)}`;
  if (/^\+201[0125]\d{8}$/.test(cleaned)) return cleaned;
  if (/^00201[0125]\d{8}$/.test(cleaned)) return `+${cleaned.slice(2)}`;
  if (/^\+\d{8,15}$/.test(cleaned)) return cleaned;
  return null;
}

export function isValidPhone(raw: string): boolean {
  return normalizePhone(raw) !== null;
}

/** Parse a positive EGP budget typed as ٣٥٬٠٠٠ / 35,000 / 35000.5 into piasters. */
export function parseBudgetMinor(raw: string): number | null {
  const value = parseDecimalInput(raw);
  if (value === null || value <= 0 || value > 100_000_000) return null;
  return Math.round(value * 100);
}

/** Parse a positive weight in grams (٢٫٥ or 2.5), bounded to a sane domain. */
export function parseWeightGrams(raw: string): number | null {
  const value = parseDecimalInput(raw);
  if (value === null || value <= 0 || value > 10_000) return null;
  return value;
}

export function isKaratOption(raw: string): boolean {
  const value = Number(normalizeDigits(raw).trim());
  return (KARAT_OPTIONS as readonly number[]).includes(value);
}

/** Count user-perceived characters (grapheme clusters), not UTF-16 units. */
export function graphemeCount(text: string): number {
  try {
    const seg = new Intl.Segmenter("ar", { granularity: "grapheme" });
    return Array.from(seg.segment(text)).length;
  } catch {
    return Array.from(text).length;
  }
}

export function graphemeSlice(text: string, max: number): string {
  try {
    const seg = new Intl.Segmenter("ar", { granularity: "grapheme" });
    return Array.from(seg.segment(text), (s) => s.segment).slice(0, max).join("");
  } catch {
    return Array.from(text).slice(0, max).join("");
  }
}

/** True when a certificate code / issuer marks the record as demo data. */
export function isDemoCertificate(code: string, issuer?: string): boolean {
  return /demo/i.test(code) || /تجريبي|demo/i.test(issuer ?? "");
}

/** UX-021: restock-alert contact must match the chosen channel. A phone
 *  typed into the email channel (or vice versa) is an error, not a guess. */
export type AlertChannel = "whatsapp" | "email";
export function validateAlertContact(
  channel: AlertChannel,
  raw: string
): { ok: true; normalized: string } | { ok: false; messageAr: string; messageEn: string } {
  const value = raw.trim();
  if (channel === "email") {
    if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value) && value.length <= 120) {
      return { ok: true, normalized: value.toLowerCase() };
    }
    return {
      ok: false,
      messageAr: "اكتب بريدًا إلكترونيًا صحيحًا لقناة البريد، أو بدّل القناة لواتساب.",
      messageEn: "Enter a valid email for the email channel, or switch the channel to WhatsApp.",
    };
  }
  const phone = normalizePhone(value);
  if (phone) return { ok: true, normalized: phone };
  return {
    ok: false,
    messageAr: "اكتب رقم موبايل صحيح لواتساب (مثال 01012345678)، أو بدّل القناة لبريد.",
    messageEn: "Enter a valid mobile number for WhatsApp (e.g. 01012345678), or switch the channel to email.",
  };
}
