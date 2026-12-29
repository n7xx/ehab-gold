/**
 * Arabic & Bilingual Search Normalization, Synonyms, and Natural-Language Filter Parser.
 * Handles:
 *  - Arabic-Indic numerals (٠-٩) <-> ASCII (0-9) and decimal separators (٢٫٥ <-> 2.5)
 *  - Hamzas (أ إ آ ٱ -> ا), ة -> ه, ى -> ي, diacritics removal, tatweel removal
 *  - Jewelry domain synonyms (دبله/دبلة/محبس, غويشة/غوايش, حلق/أقراط, سلسلة/كوليه, etc.)
 *  - Natural-language query parsing: "خاتم ٢١ مقاس ١٧ تحت ٣٠ ألف في السيوف"
 *    Never confuses ring size with weight; flags ambiguity when a number is unclear.
 */

const ARABIC_DIGITS: Record<string, string> = {
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4",
  "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
  "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4",
  "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
};

export function normalizeDigits(input: string): string {
  return input
    .replace(/[٠-٩۰-۹]/g, (ch) => ARABIC_DIGITS[ch] ?? ch)
    .replace(/٫/g, ".")
    .replace(/٬/g, ",");
}

export function normalizeArabicText(input: string): string {
  return normalizeDigits(input)
    .toLowerCase()
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, "") // diacritics
    .replace(/\u0640/g, "") // tatweel
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[^\p{L}\p{N}\s.\-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Parse a user weight input accepting both "٢٫٥" and "2.5" */
export function parseDecimalInput(raw: string): number | null {
  const cleaned = normalizeDigits(raw).replace(/,/g, "").trim();
  if (!cleaned) return null;
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

/** Convert decimal string like "5.20" to integer milligrams (5200) with zero float errors */
export function gramsToMicroGrams(raw: string | number): number {
  const str = normalizeDigits(String(raw)).replace(/,/g, "").trim();
  const match = str.match(/^(\d+)(?:\.(\d+))?$/);
  if (!match) throw new Error(`Invalid gram value: ${raw}`);
  const whole = Number(match[1]);
  const frac = (match[2] ?? "").padEnd(3, "0").slice(0, 3);
  return whole * 1000 + Number(frac);
}

export const CATEGORY_SYNONYMS: Record<string, string[]> = {
  rings: ["خاتم", "خواتم", "سوليتر", "توينز", "كوكتيل", "ring", "rings", "solitaire"],
  bands: ["دبله", "دبل", "محبس", "محابس", "دبلة", "دبلتين", "دبلتان", "band", "bands", "wedding band"],
  necklaces: ["سلسله", "سلاسل", "عقد", "عقود", "كوليه", "كوليهات", "necklace", "necklaces", "chain", "chains", "choker"],
  pendants: ["دلايه", "دلايات", "تعليقه", "تعليقات", "حرف", "pendant", "pendants", "charm", "medallion"],
  bangles: ["غويشه", "غوايش", "بنجل", "bangle", "bangles"],
  bracelets: ["اسوره", "اساور", "سوار", "انسيال", "انسيالات", "bracelet", "bracelets", "tennis"],
  earrings: ["حلق", "حلقان", "قرط", "اقراط", "earring", "earrings", "stud", "hoop", "drop"],
  anklets: ["خلخال", "خلاخيل", "anklet", "anklets"],
  sets: ["طقم", "اطقم", "شبكه", "شبكات", "نصف طقم", "set", "sets", "bridal"],
  bars: ["سبيكه", "سبائك", "بار", "bar", "bars", "bullion", "ingot"],
  coins: ["جنيه", "جنيهات", "نصف جنيه", "ربع جنيه", "ليره", "coin", "coins", "sovereign"],
};

export interface ParsedSearchQuery {
  raw: string;
  normalized: string;
  category?: string;
  karat?: number;
  size?: number;
  maxPriceMinor?: number;
  minPriceMinor?: number;
  weightGrams?: number;
  branchSlug?: string;
  color?: string;
  skuCandidate?: string;
  ambiguousNumber?: { value: number; options: ("size" | "weight" | "karat")[] };
  remainingTokens: string[];
  chips: Array<{ key: string; labelAr: string; labelEn: string; value: string }>;
}

const KNOWN_STOPWORDS = new Set([
  "في", "من", "الي", "على", "علي", "عن", "مع", "عيار", "مقاس", "وزن", "جم", "جرام",
  "تحت", "اقل", "فوق", "اكثر", "الف", "الاف", "جنيه", "مصري", "فرع", "ب", "و", "او",
  "under", "below", "above", "over", "size", "karat", "k", "branch", "in", "egp", "g", "gram",
]);

export function parseSmartSearchQuery(rawQuery: string): ParsedSearchQuery {
  const normalized = normalizeArabicText(rawQuery);
  const result: ParsedSearchQuery = {
    raw: rawQuery,
    normalized,
    remainingTokens: [],
    chips: [],
  };

  if (!normalized) return result;

  // Check SKU pattern directly (e.g., EG-RNG-001)
  const skuMatch = normalized.toUpperCase().match(/\bEG-[A-Z]{3}-\d{3,4}(?:-[A-Z0-9]+)?\b/);
  if (skuMatch) {
    result.skuCandidate = skuMatch[0];
    result.chips.push({
      key: "sku",
      labelAr: `رمز: ${skuMatch[0]}`,
      labelEn: `SKU: ${skuMatch[0]}`,
      value: skuMatch[0],
    });
    return result;
  }

  let working = normalized;

  // Detect branch ("في السيوف" / "السيوف" / "seyouf")
  if (/(?:في\s+)?(?:فرع\s+)?السيوف|\bseyouf\b|\bsuyuf\b/.test(working)) {
    result.branchSlug = "seyouf";
    result.chips.push({
      key: "branch",
      labelAr: "الفرع: السيوف",
      labelEn: "Branch: El-Seyouf",
      value: "seyouf",
    });
    working = working.replace(/(?:في\s+)?(?:فرع\s+)?السيوف|\bseyouf\b|\bsuyuf\b/g, " ");
  }

  // Detect budget cap ("تحت 30 الف" / "اقل من 25000" / "under 30000" / "under 30k")
  const maxBudgetMatch = working.match(/(?:تحت|اقل من|بحد اقصي|under|below|max)\s*(\d+(?:\.\d+)?)\s*(الف|الاف|k)?/);
  if (maxBudgetMatch) {
    let val = Number(maxBudgetMatch[1]);
    if (maxBudgetMatch[2] || (val > 0 && val <= 500 && /الف|الاف|k/.test(working))) {
      val = val * 1000;
    }
    if (val >= 1000) {
      result.maxPriceMinor = Math.round(val * 100);
      result.chips.push({
        key: "maxPrice",
        labelAr: `أقل من ${val.toLocaleString("en-US")} ج.م`,
        labelEn: `Under ${val.toLocaleString("en-US")} EGP`,
        value: String(Math.round(val)),
      });
      working = working.replace(maxBudgetMatch[0], " ");
    }
  }

  // Detect min budget
  const minBudgetMatch = working.match(/(?:فوق|اكثر من|من|above|over|min)\s*(\d+(?:\.\d+)?)\s*(الف|الاف|k)?/);
  if (minBudgetMatch) {
    let val = Number(minBudgetMatch[1]);
    if (minBudgetMatch[2]) val *= 1000;
    if (val >= 1000) {
      result.minPriceMinor = Math.round(val * 100);
      result.chips.push({
        key: "minPrice",
        labelAr: `أكثر من ${val.toLocaleString("en-US")} ج.م`,
        labelEn: `Over ${val.toLocaleString("en-US")} EGP`,
        value: String(Math.round(val)),
      });
      working = working.replace(minBudgetMatch[0], " ");
    }
  }

  // Detect explicit ring size ("مقاس 17" / "size 17")
  const sizeMatch = working.match(/(?:مقاس|قياس|size)\s*(\d{1,2}(?:\.\d)?)/);
  if (sizeMatch) {
    const s = Number(sizeMatch[1]);
    if (s >= 4 && s <= 68) {
      result.size = s;
      result.chips.push({
        key: "size",
        labelAr: `المقاس: ${s}`,
        labelEn: `Size: ${s}`,
        value: String(s),
      });
      working = working.replace(sizeMatch[0], " ");
    }
  }

  // Detect explicit weight ("وزن 5 جم" / "5.5 جرام" / "5g")
  const weightMatch = working.match(/(?:وزن\s*)?(\d+(?:\.\d+)?)\s*(?:جم|جرام|غرام|g|gram|grams)\b/);
  if (weightMatch) {
    const w = Number(weightMatch[1]);
    if (w > 0 && w <= 1000) {
      result.weightGrams = w;
      result.chips.push({
        key: "weight",
        labelAr: `الوزن: ${w} جم`,
        labelEn: `Weight: ${w} g`,
        value: String(w),
      });
      working = working.replace(weightMatch[0], " ");
    }
  }

  // Detect karat ("عيار 21" / "21k" / standalone 24, 21, 18, 14)
  const karatMatch = working.match(/(?:عيار\s*(24|21|18|14)\b|\b(24|21|18|14)\s*k\b|\b(24|21|18|14)\b)/);
  if (karatMatch) {
    const k = Number(karatMatch[1] ?? karatMatch[2] ?? karatMatch[3]);
    // Don't mistake "جنيه 24" etc. — valid karats are 24/21/18/14
    result.karat = k;
    result.chips.push({
      key: "karat",
      labelAr: `عيار ${k}`,
      labelEn: `${k}K`,
      value: String(k),
    });
    working = working.replace(karatMatch[0], " ");
  }

  // Detect gold color
  if (/ابيض|white/.test(working)) {
    result.color = "white";
    result.chips.push({ key: "color", labelAr: "ذهب أبيض", labelEn: "White Gold", value: "white" });
    working = working.replace(/ذهب\s*ابيض|ابيض|white\s*gold|white/g, " ");
  } else if (/وردي|روز|rose/.test(working)) {
    result.color = "rose";
    result.chips.push({ key: "color", labelAr: "ذهب وردي", labelEn: "Rose Gold", value: "rose" });
    working = working.replace(/ذهب\s*(?:وردي|روز)|وردي|روز|rose\s*gold|rose/g, " ");
  } else if (/اصفر|yellow/.test(working)) {
    result.color = "yellow";
    result.chips.push({ key: "color", labelAr: "ذهب أصفر", labelEn: "Yellow Gold", value: "yellow" });
    working = working.replace(/ذهب\s*اصفر|اصفر|yellow\s*gold|yellow/g, " ");
  }

  // Detect category via normalized synonyms
  const padded = ` ${working} `;
  let bestCat: { slug: string; match: string } | undefined;
  for (const [slug, synonyms] of Object.entries(CATEGORY_SYNONYMS)) {
    for (const syn of synonyms) {
      const normSyn = normalizeArabicText(syn);
      if (padded.includes(` ${normSyn} `)) {
        if (!bestCat || normSyn.length > bestCat.match.length) {
          bestCat = { slug, match: normSyn };
        }
      }
    }
  }
  if (bestCat) {
    result.category = bestCat.slug;
    const catLabels: Record<string, [string, string]> = {
      rings: ["خواتم", "Rings"],
      bands: ["دبل ومحابس", "Wedding Bands"],
      necklaces: ["سلاسل وعقود", "Necklaces"],
      pendants: ["دلايات", "Pendants"],
      bangles: ["غوايش", "Bangles"],
      bracelets: ["أساور وإنسيالات", "Bracelets"],
      earrings: ["حلقان", "Earrings"],
      anklets: ["خلاخيل", "Anklets"],
      sets: ["أطقم وشبكات", "Bridal Sets"],
      bars: ["سبائك", "Gold Bars"],
      coins: ["جنيهات ذهبية", "Gold Coins"],
    };
    const [ar, en] = catLabels[bestCat.slug] ?? [bestCat.slug, bestCat.slug];
    result.chips.push({ key: "category", labelAr: ar, labelEn: en, value: bestCat.slug });
    working = working.replace(new RegExp(`\\b${bestCat.match}\\b`, "g"), " ");
    // Arabic word boundary fallback
    working = working.replace(` ${bestCat.match} `, " ").replace(bestCat.match, " ");
  }

  // Detect ambiguous standalone numbers like "خاتم 16" (could be size 16 or weight 16g)
  const leftover = working.split(/\s+/).filter((t) => t && !KNOWN_STOPWORDS.has(t));
  for (const tok of leftover) {
    if (/^\d{1,2}$/.test(tok) && !result.size && !result.weightGrams) {
      const num = Number(tok);
      if (num >= 10 && num <= 26 && num !== 14 && num !== 18 && num !== 21 && num !== 24) {
        result.ambiguousNumber = { value: num, options: ["size", "weight"] };
      } else {
        result.remainingTokens.push(tok);
      }
    } else {
      result.remainingTokens.push(tok);
    }
  }

  return result;
}

export function buildSearchableTokens(parts: (string | null | undefined)[]): string {
  const joined = parts.filter(Boolean).join(" ");
  const norm = normalizeArabicText(joined);
  // Add synonym expansion
  const extra: string[] = [];
  for (const [slug, syns] of Object.entries(CATEGORY_SYNONYMS)) {
    if (norm.includes(slug) || syns.some((s) => norm.includes(normalizeArabicText(s)))) {
      extra.push(...syns.map(normalizeArabicText));
    }
  }
  return Array.from(new Set([...norm.split(" "), ...extra])).filter(Boolean).join(" ");
}
