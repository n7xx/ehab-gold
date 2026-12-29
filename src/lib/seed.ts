/**
 * Deterministic Seed Generator for EHAB GOLD (Section 24).
 * Produces EXACTLY 120 catalog designs across 11 categories, real physical units,
 * edge cases, promotions, policies, learn articles, demo accounts, and rate history.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { getDb, newId, nowIso } from "./db";
import { hashPassword } from "./auth";
import { buildSearchableTokens } from "./arabic";

interface CatDef {
  slug: string;
  group_type: "jewelry" | "bullion";
  name_ar: string;
  name_en: string;
  description_ar: string;
  description_en: string;
  image_url: string;
  count: number;
  skuCode: string;
  sort_order: number;
}

export const SEED_CATEGORIES: CatDef[] = [
  {
    slug: "rings",
    group_type: "jewelry",
    name_ar: "خواتم",
    name_en: "Rings",
    description_ar: "سوليتر وتوينز وكوكتيل وخواتم ناعمة ورجالي بعيارات 21 و18.",
    description_en: "Solitaire, twins, cocktail, everyday and men's rings in 21K and 18K gold.",
    image_url: "/images/cat-rings.jpg",
    count: 18,
    skuCode: "RNG",
    sort_order: 1,
  },
  {
    slug: "bands",
    group_type: "jewelry",
    name_ar: "دبل ومحابس",
    name_en: "Wedding Bands",
    description_ar: "دبل ومحابس فردية وزوجية بمقاسات ونقوش مستقلة لكل قطعة.",
    description_en: "Single and paired wedding bands with independent sizing and engraving.",
    image_url: "/images/cat-bands.jpg",
    count: 14,
    skuCode: "BND",
    sort_order: 2,
  },
  {
    slug: "necklaces",
    group_type: "jewelry",
    name_ar: "سلاسل وعقود",
    name_en: "Necklaces & Chains",
    description_ar: "سلاسل وعقود وكوليهات بأطوال دقيقة وأقفال آمنة.",
    description_en: "Chains, necklaces, and chokers with exact lengths and secure clasps.",
    image_url: "/images/cat-necklaces.jpg",
    count: 14,
    skuCode: "NCK",
    sort_order: 3,
  },
  {
    slug: "bangles",
    group_type: "jewelry",
    name_ar: "غوايش",
    name_en: "Bangles",
    description_ar: "غوايش مفردة وأطقم منقوشة عيار 21 بتوضيح عدد القطع.",
    description_en: "Single and stacked 21K Egyptian engraved bangles with piece count clarity.",
    image_url: "/images/cat-bangles.jpg",
    count: 10,
    skuCode: "BNG",
    sort_order: 4,
  },
  {
    slug: "bracelets",
    group_type: "jewelry",
    name_ar: "أساور وإنسيالات",
    name_en: "Bracelets",
    description_ar: "أساور هيرنجبون وإنسيالات تنس ناعمة للاستخدام اليومي والمناسبات.",
    description_en: "Fluid herringbone and delicate stone-set tennis bracelets.",
    image_url: "/images/cat-bracelets.jpg",
    count: 10,
    skuCode: "BRC",
    sort_order: 5,
  },
  {
    slug: "earrings",
    group_type: "jewelry",
    name_ar: "حلقان",
    name_en: "Earrings",
    description_ar: "حلقان مسمار ودائرية ومتدلية بوزن الزوج الواضح.",
    description_en: "Stud, hoop, and chandelier drop earrings priced clearly by pair.",
    image_url: "/images/cat-earrings.jpg",
    count: 12,
    skuCode: "EAR",
    sort_order: 6,
  },
  {
    slug: "pendants",
    group_type: "jewelry",
    name_ar: "دلايات",
    name_en: "Pendants",
    description_ar: "دلايات وحروف وتعليقات متوافقة مع السلاسل (تُباع السلسلة منفردة ما لم يُذكر).",
    description_en: "Medallions and charms. Chains are sold separately unless explicitly included.",
    image_url: "/images/cat-pendants.jpg",
    count: 8,
    skuCode: "PND",
    sort_order: 7,
  },
  {
    slug: "sets",
    group_type: "jewelry",
    name_ar: "أطقم وشبكات",
    name_en: "Bridal Sets",
    description_ar: "أطقم كاملة ونصف أطقم للشبكة والخطوبة بمحتويات موثقة.",
    description_en: "Complete and half bridal sets with explicit component breakdown.",
    image_url: "/images/cat-sets.jpg",
    count: 10,
    skuCode: "SET",
    sort_order: 8,
  },
  {
    slug: "anklets",
    group_type: "jewelry",
    name_ar: "خلاخيل",
    name_en: "Anklets",
    description_ar: "خلاخيل رقيقة بتعليقات ذهبية وأطوال قابلة للتعديل.",
    description_en: "Fine gold anklets with adjustable chain lengths.",
    image_url: "/images/cat-anklets.jpg",
    count: 4,
    skuCode: "ANK",
    sort_order: 9,
  },
  {
    slug: "bars",
    group_type: "bullion",
    name_ar: "سبائك ذهبية",
    name_en: "Gold Bars",
    description_ar: "سبائك عيار 24 نقاء 999.9 مغلفة بشهادة ومقارنة تكلفة الجرام الشاملة.",
    description_en: "Sealed 24K (999.9) fine gold bars with transparent all-in per-gram pricing.",
    image_url: "/images/cat-bars.svg",
    count: 12,
    skuCode: "BAR",
    sort_order: 10,
  },
  {
    slug: "coins",
    group_type: "bullion",
    name_ar: "جنيهات ذهبية",
    name_en: "Gold Coins",
    description_ar: "جنيه ونصف وربع جنيه عيار 21 بالوزن الفعلي لكل قطعة.",
    description_en: "21K Egyptian sovereign coins, halves, and quarters with exact weights.",
    image_url: "/images/cat-coins.svg",
    count: 8,
    skuCode: "CON",
    sort_order: 11,
  },
];

const RING_IMAGES = [
  "/images/ring-solitaire.jpg",
  "/images/ring-cocktail.jpg",
  "/images/cat-rings.jpg",
  "/images/ring-solitaire-white.jpg",
  "/images/ring-cocktail-rose.jpg",
];

const BAND_IMAGES = ["/images/cat-bands.jpg", "/images/band-wide.jpg", "/images/band-slim.jpg"];
const NECKLACE_IMAGES = ["/images/cat-necklaces.jpg", "/images/necklace-choker.jpg", "/images/necklace-layered.jpg"];
const BANGLE_IMAGES = ["/images/cat-bangles.jpg", "/images/bangle-macro.jpg"];
const BRACELET_IMAGES = ["/images/cat-bracelets.jpg", "/images/bracelet-herringbone.jpg", "/images/bracelet-tennis.jpg"];

function seededRandom(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function runSeed(opts: { forceReset?: boolean } = {}) {
  const db = getDb();
  const existingCount = (db.prepare("SELECT COUNT(*) as c FROM products").get() as { c: number }).c;
  if (existingCount > 0 && !opts.forceReset) {
    return { skipped: true, productsCount: existingCount };
  }

  if (opts.forceReset) {
    db.exec(`
      DELETE FROM share_votes;
      DELETE FROM share_tokens;
      DELETE FROM bridal_sets;
      DELETE FROM wishlist_items;
      DELETE FROM wishlists;
      DELETE FROM cart_lines;
      DELETE FROM carts;
      DELETE FROM payment_events;
      DELETE FROM payment_attempts;
      DELETE FROM deposit_allocations;
      DELETE FROM order_lines;
      DELETE FROM orders;
      DELETE FROM bookings;
      DELETE FROM holds;
      DELETE FROM quotes;
      DELETE FROM transfers;
      DELETE FROM unit_components;
      DELETE FROM inventory_units;
      DELETE FROM variants;
      DELETE FROM products;
      DELETE FROM categories;
      DELETE FROM rate_proposals;
      DELETE FROM rate_snapshots;
      DELETE FROM promotions;
      DELETE FROM service_requests;
      DELETE FROM price_alerts;
      DELETE FROM stock_alerts;
      DELETE FROM outbox_events;
      DELETE FROM idempotency_keys;
      DELETE FROM audit_log;
      DELETE FROM learn_articles;
      DELETE FROM policy_versions;
      DELETE FROM settings;
      DELETE FROM branch_memberships;
      DELETE FROM branches;
    `);
  }

  const now = nowIso();
  const rand = seededRandom(20261229);

  // 1. Settings
  const setSetting = db.prepare(
    "INSERT OR REPLACE INTO settings (key, value_json, updated_at) VALUES (?, ?, ?)"
  );
  setSetting.run("demo_mode", JSON.stringify(true), now);
  setSetting.run("whatsapp_number", JSON.stringify("201274777793"), now);
  setSetting.run("quote_ttl_seconds", JSON.stringify(300), now); // 5 minutes server clock
  setSetting.run("hold_ttl_seconds", JSON.stringify(600), now); // 10 minutes
  setSetting.run("rates_paused", JSON.stringify(false), now);
  setSetting.run("delivery_flat_egp_minor", JSON.stringify(15000), now); // 150 EGP
  setSetting.run("delivery_max_insured_minor", JSON.stringify(15000000), now); // 150,000 EGP insured cap
  setSetting.run("gift_wrap_luxury_minor", JSON.stringify(25000), now); // 250 EGP
  setSetting.run("covered_governorates", JSON.stringify(["الإسكندرية", "القاهرة", "الجيزة", "Alexandria", "Cairo", "Giza"]), now);

  // 2. Branches (El-Seyouf public + Sandbox isolated hidden branch)
  const insBranch = db.prepare(`
    INSERT OR IGNORE INTO branches
    (id, slug, market_code, name_ar, name_en, address_ar, address_en, phone, whatsapp, timezone, open_hour, close_hour, is_public, is_sandbox, slot_capacity, maps_url, coordinates)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insBranch.run(
    "br_seyouf",
    "seyouf",
    "eg",
    "فرع السيوف — الإسكندرية",
    "El-Seyouf Flagship — Alexandria",
    "السيوف شماعة، الإسكندرية، مصر (عنوان تجريبي — يُعتمد قبل الإطلاق)",
    "El-Seyouf, Alexandria, Egypt (Demo placeholder — verify before launch)",
    "+201274777793",
    "201274777793",
    "Africa/Cairo",
    11,
    22,
    1,
    0,
    3,
    "https://maps.google.com/?q=El+Seyouf+Alexandria+Egypt",
    "31.233,29.983"
  );
  insBranch.run(
    "br_sandbox",
    "sandbox-test",
    "eg",
    "خزنة اختبار داخلية (غير عام)",
    "Internal Test Vault (Hidden)",
    "بيئة اختبار داخلية معزولة — لا تظهر للجمهور",
    "Isolated test vault — not visible to customers",
    null,
    null,
    "Africa/Cairo",
    10,
    20,
    0,
    1,
    1,
    null,
    null
  );

  // 3. Demo Users: created ONLY in explicit demo mode, never in production.
  const demoEnabled = process.env.DEMO_MODE === "true";
  const demoPasswords = new Map<string, string>();
  const demoUsers: Array<{ id: string; email: string; phone: string; fullName: string; role: string; branchIds: string[] }> = [
    { id: "usr_admin", email: "admin@ehabgold.demo", phone: "+201000000001", fullName: "إدارة قصر إيهاب (تجريبي)", role: "admin", branchIds: ["br_seyouf", "br_sandbox"] },
    { id: "usr_sales", email: "sales@ehabgold.demo", phone: "+201000000002", fullName: "مسؤول مبيعات السيوف", role: "sales", branchIds: ["br_seyouf"] },
    { id: "usr_pricing", email: "pricing@ehabgold.demo", phone: "+201000000003", fullName: "مسؤول التسعير", role: "pricing", branchIds: ["br_seyouf"] },
    { id: "usr_inventory", email: "inventory@ehabgold.demo", phone: "+201000000004", fullName: "مسؤول المخزون والجرد", role: "inventory", branchIds: ["br_seyouf", "br_sandbox"] },
    { id: "usr_finance", email: "finance@ehabgold.demo", phone: "+201000000005", fullName: "المالية والمصالحات", role: "finance", branchIds: ["br_seyouf"] },
    { id: "usr_customer", email: "customer@ehabgold.demo", phone: "+201000000099", fullName: "مريم أحمد (عميلة تجريبية)", role: "customer", branchIds: [] },
  ];

  const insUser = db.prepare(`
    INSERT OR IGNORE INTO users (id, email, phone, full_name, password_hash, role, locale, marketing_consent, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'ar', 0, ?)
  `);
  const insMem = db.prepare("INSERT OR IGNORE INTO branch_memberships (user_id, branch_id) VALUES (?, ?)");
  if (demoEnabled) {
    for (const u of demoUsers) {
      const password = process.env.DEMO_PASSWORD || `EhabDemo#${crypto.randomBytes(12).toString("base64url")}`;
      demoPasswords.set(u.email, password);
      insUser.run(u.id, u.email, u.phone, u.fullName, hashPassword(password), u.role, now);
      for (const bid of u.branchIds) insMem.run(u.id, bid);
    }
  }

  // Persist local demo credentials hint strictly outside public/ and source code
  if (demoEnabled && process.env.NODE_ENV !== "production") {
    const dataDir = path.join(process.cwd(), "data");
    fs.mkdirSync(dataDir, { recursive: true });
    if (!fs.existsSync(path.join(dataDir, "demo-credentials.txt")) || opts.forceReset) {
      fs.writeFileSync(
        path.join(dataDir, "demo-credentials.txt"),
        "EHAB GOLD LOCAL DEMO ACCOUNTS (DO NOT COMMIT)\n" +
          demoUsers.map((u) => `${u.role.padEnd(10)} ${u.email}  ${demoPasswords.get(u.email) ?? ""}`).join("\n") +
          "\n"
      );
    }
  }

  // 4. Rate Snapshots (historical series + active snapshot with exact 4,000 EGP/g 21K sell rate!)
  const insRate = db.prepare(`
    INSERT INTO rate_snapshots
    (id, market_code, currency, source_name, status, sell_24_minor, buy_24_minor, sell_21_minor, buy_21_minor, sell_18_minor, buy_18_minor, sell_14_minor, buy_14_minor, pound_sell_minor, pound_buy_minor, ounce_usd_cents, sequence_num, is_active, recorded_at)
    VALUES (?, 'eg', 'EGP', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const base21Sell = 400000; // 4,000.00 EGP/g — matches Section 11 test example verbatim!
  const offsets = [
    -18000, -16500, -15000, -12000, -11000, -9000, -10500, -8000, -7200, -5500,
    -6000, -4500, -3200, -2800, -1500, -2100, -1000, -500, 0,
  ];
  offsets.forEach((delta, idx) => {
    const isLast = idx === offsets.length - 1;
    const sell21 = base21Sell + delta;
    const buy21 = sell21 - 4000; // 40 EGP spread
    const sell24 = Math.round((sell21 * 24) / 21);
    const buy24 = sell24 - 4500;
    const sell18 = Math.round((sell21 * 18) / 21);
    const buy18 = sell18 - 3500;
    const sell14 = Math.round((sell21 * 14) / 21);
    const buy14 = sell14 - 3000;
    const poundSell = sell21 * 8;
    const poundBuy = buy21 * 8;
    const hoursAgo = (offsets.length - 1 - idx) * (idx < 10 ? 36 : 4);
    const ts = new Date(Date.now() - hoursAgo * 3600 * 1000).toISOString();
    insRate.run(
      isLast ? "rate_active_demo" : `rate_hist_${idx + 1}`,
      "بيانات تسعير تجريبية — قصر إيهاب",
      "demo",
      sell24,
      buy24,
      sell21,
      buy21,
      sell18,
      buy18,
      sell14,
      buy14,
      poundSell,
      poundBuy,
      268500 + Math.round(delta / 2),
      idx + 1,
      isLast ? 1 : 0,
      ts
    );
  });

  // 5. Promotions
  const insPromo = db.prepare(`
    INSERT INTO promotions (code, title_ar, title_en, scope, discount_type, value, max_discount_minor, active, expires_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);
  const nextMonth = new Date(Date.now() + 30 * 86400000).toISOString();
  insPromo.run("WORK10", "خصم 10% على المصنعية فقط", "10% off workmanship only", "workmanship", "percent_bps", 1000, null, nextMonth);
  insPromo.run("WORK100", "خصم 100% على المصنعية (لا يشمل المعدن أو الفصوص)", "100% off workmanship (excl. metal & stones)", "workmanship", "percent_bps", 10000, null, nextMonth);
  insPromo.run("GIFT500", "خصم 500 ج.م على المصنعية", "500 EGP off workmanship", "workmanship", "fixed_minor", 50000, 50000, nextMonth);

  // 6. Categories
  const insCat = db.prepare(`
    INSERT INTO categories (id, slug, group_type, name_ar, name_en, description_ar, description_en, image_url, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const c of SEED_CATEGORIES) {
    insCat.run(`cat_${c.slug}`, c.slug, c.group_type, c.name_ar, c.name_en, c.description_ar, c.description_en, c.image_url, c.sort_order);
  }

  // 7. Products, Variants, and Physical Inventory Units (EXACTLY 120 designs!)
  const insProd = db.prepare(`
    INSERT INTO products
    (id, slug, sku_prefix, category_slug, name_ar, name_en, description_ar, description_en, karat, color, style_tags, occasion_tags, is_standard_qty, is_pair_bands, is_indivisible_set, is_made_to_order, supplier_all_inclusive, workmanship_type, workmanship_value, stones_minor, stones_desc_ar, stones_desc_en, dimensions_ar, dimensions_en, clasp_ar, clasp_en, package_contents_ar, package_contents_en, piece_count, image_url, gallery_json, search_tokens, featured, is_new, is_bestseller, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insVar = db.prepare(`
    INSERT INTO variants (id, product_id, sku, label_ar, label_en, size_value, length_cm, color, karat, gross_micro_grams, non_gold_micro_grams, image_url)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insUnit = db.prepare(`
    INSERT INTO inventory_units (id, unit_code, variant_id, product_id, branch_id, gross_micro_grams, non_gold_micro_grams, status, quantity, certificate_code, weighed_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const STYLES = ["classic", "oriental", "soft", "geometric", "luxury"];
  const COLORS = ["yellow", "white", "rose"];
  const ARABIC_ADJECTIVES = [
    ["نور", "Noor"], ["سلطان", "Sultan"], ["ليان", "Layan"], ["فجر", "Fajr"],
    ["تاج", "Taj"], ["فيروز", "Fayrouz"], ["ياسمين", "Yasmin"], ["روان", "Rawan"],
    ["أصالة", "Asala"], ["زمرد", "Zomorod"], ["سندس", "Sondos"], ["مروة", "Marwa"],
    ["السيوف", "El-Seyouf"], ["قصر", "Qasr"], ["ألماس", "Almas"], ["زهوة", "Zahwa"],
    ["شمس", "Shams"], ["لؤلؤة", "Loloa"],
  ];

  // Helper to create exact featured showcase records
  function addFeaturedRecord(cfg: {
    id: string;
    slug: string;
    skuPrefix: string;
    cat: string;
    nameAr: string;
    nameEn: string;
    descAr: string;
    descEn: string;
    karat: number;
    color?: string;
    style?: string;
    occasions?: string;
    isStandardQty?: boolean;
    isPairBands?: boolean;
    isIndivisibleSet?: boolean;
    isMadeToOrder?: boolean;
    supplierAllInclusive?: boolean;
    workType: "per_gram" | "per_unit" | "percent" | "included";
    workValue: number;
    stonesMinor?: number;
    stonesAr?: string;
    stonesEn?: string;
    dimsAr?: string;
    dimsEn?: string;
    claspAr?: string;
    claspEn?: string;
    pkgAr?: string;
    pkgEn?: string;
    pieceCount?: number;
    imageUrl: string;
    gallery?: string[];
    featured?: boolean;
    isNew?: boolean;
    isBestseller?: boolean;
    variants: Array<{
      id: string;
      sku: string;
      labelAr: string;
      labelEn: string;
      sizeValue?: number | null;
      lengthCm?: number | null;
      color?: string;
      grossMicro: number;
      nonGoldMicro?: number;
      imageUrl?: string | null;
      units: Array<{
        id: string;
        code: string;
        branchId: string;
        status: string;
        qty?: number;
        cert?: string;
      }>;
    }>;
  }) {
    const tokens = buildSearchableTokens([
      cfg.skuPrefix,
      cfg.nameAr,
      cfg.nameEn,
      cfg.cat,
      `عيار ${cfg.karat}`,
      `${cfg.karat}k`,
      cfg.color ?? "yellow",
      cfg.style ?? "classic",
      cfg.occasions ?? "",
    ]);
    insProd.run(
      cfg.id, cfg.slug, cfg.skuPrefix, cfg.cat, cfg.nameAr, cfg.nameEn, cfg.descAr, cfg.descEn,
      cfg.karat, cfg.color ?? "yellow", cfg.style ?? "classic", cfg.occasions ?? "bridal,gift",
      cfg.isStandardQty ? 1 : 0, cfg.isPairBands ? 1 : 0, cfg.isIndivisibleSet ? 1 : 0,
      cfg.isMadeToOrder ? 1 : 0, cfg.supplierAllInclusive ? 1 : 0,
      cfg.workType, cfg.workValue, cfg.stonesMinor ?? 0,
      cfg.stonesAr ?? null, cfg.stonesEn ?? null,
      cfg.dimsAr ?? null, cfg.dimsEn ?? null,
      cfg.claspAr ?? null, cfg.claspEn ?? null,
      cfg.pkgAr ?? "علبة قصر إيهاب المخملية + فاتورة ضريبية معتمدة + شهادة الوزن والعيار",
      cfg.pkgEn ?? "Ehab Gold velvet box + Official invoice + Weight & karat certificate",
      cfg.pieceCount ?? 1,
      cfg.imageUrl,
      JSON.stringify(cfg.gallery ?? [cfg.imageUrl]),
      tokens,
      cfg.featured ? 1 : 0,
      cfg.isNew ? 1 : 0,
      cfg.isBestseller ? 1 : 0,
      "active",
      now
    );
    for (const v of cfg.variants) {
      insVar.run(
        v.id, cfg.id, v.sku, v.labelAr, v.labelEn,
        v.sizeValue ?? null, v.lengthCm ?? null, v.color ?? cfg.color ?? "yellow",
        cfg.karat, v.grossMicro, v.nonGoldMicro ?? 0, v.imageUrl ?? cfg.imageUrl
      );
      for (const u of v.units) {
        insUnit.run(
          u.id, u.code, v.id, cfg.id, u.branchId,
          v.grossMicro, v.nonGoldMicro ?? 0, u.status, u.qty ?? 1,
          u.cert ?? null, now, now
        );
      }
    }
  }

  // Track how many we added per category
  const addedPerCat: Record<string, number> = {};
  const incCat = (cat: string) => {
    addedPerCat[cat] = (addedPerCat[cat] ?? 0) + 1;
  };

  // --- SPECIAL TEST RECORD #1: EXACT SECTION 11 PRICING EXAMPLE RING ---
  // Gross: 5.20g (5200), Non-gold: 0.20g (200) -> Billable: 5.00g * 4,000 = 20,000
  // Workmanship: 200 EGP/g -> 1,000 EGP. Stones: 600 EGP.
  // Before coupon/delivery: 21,600 EGP. With WORK10 (-100) + Delivery (+150) = 21,650 EGP!
  // With 2,000 deposit: remaining = 19,650 EGP!
  addFeaturedRecord({
    id: "prod_pricing_ring",
    slug: "solitaire-classic-sample",
    skuPrefix: "EG-RNG-001",
    cat: "rings",
    nameAr: "خاتم سوليتر كلاسيك — مثال التسعير الدقيق",
    nameEn: "Classic Solitaire Ring — Pricing Reference",
    descAr: "خاتم سوليتر كلاسيك عيار 21 بوزن إجمالي 5.20 جم (منها 0.20 جم فصوص مستبعدة من وزن الذهب القابل للتسعير). مصنعية 200 ج.م للجرام.",
    descEn: "21K classic solitaire ring weighing 5.20g gross (0.20g non-gold stones excluded from billable metal). 200 EGP/g workmanship.",
    karat: 21,
    color: "yellow",
    style: "classic",
    occasions: "bridal,engagement,gift",
    workType: "per_gram",
    workValue: 20000, // 200 EGP/g
    stonesMinor: 60000, // 600 EGP
    stonesAr: "فص زيركون مقصوص على طراز الألماس — وزن الفص 0.20 جم (مفصول عن وزن الذهب)",
    stonesEn: "Diamond-cut cubic zirconia — 0.20g stone weight (excluded from billable gold)",
    dimsAr: "عرض السوار 2.4 مم • ارتفاع الفص 4.8 مم",
    dimsEn: "Band width 2.4 mm • Prong height 4.8 mm",
    imageUrl: "/images/ring-solitaire.jpg",
    gallery: ["/images/ring-solitaire.jpg", "/images/cat-rings.jpg", "/images/ring-solitaire-white.jpg"],
    featured: true,
    isNew: true,
    isBestseller: true,
    variants: [
      {
        id: "var_pr_17",
        sku: "EG-RNG-001-S17",
        labelAr: "مقاس 17 — ذهب أصفر",
        labelEn: "Size 17 — Yellow Gold",
        sizeValue: 17,
        color: "yellow",
        grossMicro: 5200,
        nonGoldMicro: 200,
        imageUrl: "/images/ring-solitaire.jpg",
        units: [{ id: "unit_pr_17_a", code: "U-RNG001-17A", branchId: "br_seyouf", status: "available", cert: "EG-CERT-2026-0001" }],
      },
      {
        id: "var_pr_18",
        sku: "EG-RNG-001-S18",
        labelAr: "مقاس 18 — ذهب أصفر",
        labelEn: "Size 18 — Yellow Gold",
        sizeValue: 18,
        color: "yellow",
        grossMicro: 5650,
        nonGoldMicro: 200,
        imageUrl: "/images/cat-rings.jpg",
        units: [{ id: "unit_pr_18_a", code: "U-RNG001-18A", branchId: "br_seyouf", status: "available", cert: "EG-CERT-2026-0002" }],
      },
      {
        id: "var_pr_17_w",
        sku: "EG-RNG-001-S17W",
        labelAr: "مقاس 17 — ذهب أبيض",
        labelEn: "Size 17 — White Gold",
        sizeValue: 17,
        color: "white",
        grossMicro: 5300,
        nonGoldMicro: 200,
        imageUrl: "/images/ring-solitaire-white.jpg",
        units: [{ id: "unit_pr_17_w", code: "U-RNG001-17W", branchId: "br_sandbox", status: "in_transfer", cert: "EG-CERT-2026-0003" }],
      },
    ],
  });
  incCat("rings");

  // --- SPECIAL TEST RECORD #2: BRIDAL 100K SCENARIO RING (24,000 EGP = 5.5g * 4000 + 2000 work) ---
  addFeaturedRecord({
    id: "prod_bridal_ring_24k",
    slug: "bridal-ring-24k-budget",
    skuPrefix: "EG-RNG-002",
    cat: "rings",
    nameAr: "خاتم خطوبة ألماسية منقوش",
    nameEn: "Engraved Engagement Ring",
    descAr: "خاتم خطوبة عيار 21 بتصميم كلاسيكي بارز يناسب الشبكة المصرية الفاخرة.",
    descEn: "21K engraved engagement ring tailored for the modern Egyptian bridal suite.",
    karat: 21,
    style: "luxury",
    occasions: "bridal,engagement",
    workType: "per_unit",
    workValue: 200000, // 2,000 EGP -> 5.5g * 4000 (22,000) + 2,000 = 24,000 EGP
    imageUrl: "/images/ring-cocktail.jpg",
    gallery: ["/images/ring-cocktail.jpg", "/images/ring-cocktail-rose.jpg"],
    featured: true,
    isNew: true,
    variants: [
      {
        id: "var_br_ring_16",
        sku: "EG-RNG-002-S16",
        labelAr: "مقاس 16",
        labelEn: "Size 16",
        sizeValue: 16,
        grossMicro: 5500,
        nonGoldMicro: 0,
        units: [
          { id: "unit_br_ring_1", code: "U-BR-RNG1", branchId: "br_seyouf", status: "available", cert: "EG-CERT-2026-0010" },
          { id: "unit_br_ring_2", code: "U-BR-RNG2", branchId: "br_seyouf", status: "available", cert: "EG-CERT-2026-0011" },
        ],
      },
    ],
  });
  incCat("rings");

  // --- SPECIAL TEST RECORD #3: LAST-UNIT EXCLUSIVE RING ---
  addFeaturedRecord({
    id: "prod_last_unit_ring",
    slug: "imperial-last-unit-ring",
    skuPrefix: "EG-RNG-003",
    cat: "rings",
    nameAr: "خاتم القصر الملكي — قطعة وحيدة",
    nameEn: "Imperial Palace Ring — Last Piece",
    descAr: "قطعة فريدة واحدة متوفرة في فرع السيوف لاختبار حجز آخر وحدة ومنع البيع المزدوج.",
    descEn: "Single unique physical unit available at El-Seyouf branch for concurrency testing.",
    karat: 21,
    style: "oriental",
    workType: "per_gram",
    workValue: 22000,
    stonesMinor: 45000,
    imageUrl: "/images/cat-rings.jpg",
    featured: true,
    variants: [
      {
        id: "var_last_unit",
        sku: "EG-RNG-003-S17",
        labelAr: "مقاس 17 — قطعة وحيدة",
        labelEn: "Size 17 — Single Unit",
        sizeValue: 17,
        grossMicro: 6200,
        nonGoldMicro: 200,
        units: [{ id: "unit_last_one", code: "U-LAST-001", branchId: "br_seyouf", status: "available", cert: "EG-CERT-2026-0099" }],
      },
    ],
  });
  incCat("rings");

  // --- SPECIAL TEST RECORD #4: OUT-OF-STOCK RING ---
  addFeaturedRecord({
    id: "prod_oos_ring",
    slug: "noor-pearl-out-of-stock",
    skuPrefix: "EG-RNG-004",
    cat: "rings",
    nameAr: "خاتم لؤلؤة وردي — نفذ مؤقتًا",
    nameEn: "Rose Gold Pearl Ring — Sold Out",
    descAr: "نفذت الكمية حاليًا في المعرض. يمكنك تفعيل تنبيه التوفر أو اختيار بديل بنفس العيار أو السعر.",
    descEn: "Currently out of stock. Subscribe for restock alerts or explore matching alternatives.",
    karat: 18,
    color: "rose",
    style: "soft",
    workType: "per_gram",
    workValue: 28000,
    imageUrl: "/images/ring-cocktail-rose.jpg",
    variants: [
      {
        id: "var_oos_16",
        sku: "EG-RNG-004-S16",
        labelAr: "مقاس 16 — ذهب وردي",
        labelEn: "Size 16 — Rose Gold",
        sizeValue: 16,
        color: "rose",
        grossMicro: 4100,
        units: [],
      },
    ],
  });
  incCat("rings");

  // --- SPECIAL TEST RECORD #5: MADE-TO-ORDER RING ---
  addFeaturedRecord({
    id: "prod_mto_ring",
    slug: "bespoke-filigree-ring-mto",
    skuPrefix: "EG-RNG-005",
    cat: "rings",
    nameAr: "خاتم نقش يدوي — تصنيع حسب الطلب",
    nameEn: "Bespoke Filigree Ring — Made to Order",
    descAr: "يُصنّع حسب المقاس المطلوب خلال 10–14 يوم عمل. الوزن التقديري 5.0–5.8 جم ويُعتمد الوزن النهائي قبل أي خصم إضافي.",
    descEn: "Crafted to your exact size within 10–14 business days. Estimated weight 5.0–5.8g; final weight approved before billing.",
    karat: 21,
    style: "oriental",
    isMadeToOrder: true,
    workType: "per_gram",
    workValue: 26000,
    imageUrl: "/images/ring-cocktail.jpg",
    variants: [
      {
        id: "var_mto_17",
        sku: "EG-RNG-005-CUSTOM",
        labelAr: "مقاس مخصص (10–14 يومًا)",
        labelEn: "Custom Size (10–14 days)",
        sizeValue: null,
        grossMicro: 5400,
        units: [{ id: "unit_mto_1", code: "U-MTO-001", branchId: "br_seyouf", status: "made_to_order", qty: 99 }],
      },
    ],
  });
  incCat("rings");

  // --- SPECIAL TEST RECORD #6: ENGRAVED WEDDING BAND PAIR (32,000 EGP for Bridal 100K!) ---
  addFeaturedRecord({
    id: "prod_bridal_bands_32k",
    slug: "royal-engraved-bands-pair",
    skuPrefix: "EG-BND-001",
    cat: "bands",
    nameAr: "زوج دبل منقوشة ملكي — مقاسان مستقلان",
    nameEn: "Royal Engraved Wedding Band Pair",
    descAr: "زوج دبلتان عيار 21 (رجالي وحريمي) بمقاسين ونقشين مستقلين. السعر يشمل الدبلتين معًا.",
    descEn: "Matching 21K wedding band pair with independent sizes and engravings. Price covers both bands together.",
    karat: 21,
    style: "classic",
    occasions: "bridal,wedding,engagement",
    isPairBands: true,
    pieceCount: 2,
    workType: "per_unit",
    workValue: 200000, // 7.5g * 4000 (30,000) + 2,000 = 32,000 EGP!
    dimsAr: "عرض الرجالي 5 مم • عرض الحريمي 3.5 مم",
    dimsEn: "His width 5 mm • Her width 3.5 mm",
    imageUrl: "/images/cat-bands.jpg",
    gallery: ["/images/cat-bands.jpg", "/images/band-wide.jpg", "/images/band-slim.jpg"],
    featured: true,
    isBestseller: true,
    variants: [
      {
        id: "var_band_pair_std",
        sku: "EG-BND-001-PAIR",
        labelAr: "زوج دبل (مقاسان مستقلان)",
        labelEn: "Pair (Independent Sizes)",
        sizeValue: 18,
        grossMicro: 7500,
        units: [
          { id: "unit_br_band_1", code: "U-BR-BND1", branchId: "br_seyouf", status: "available", cert: "EG-CERT-2026-0020" },
          { id: "unit_br_band_2", code: "U-BR-BND2", branchId: "br_seyouf", status: "available", cert: "EG-CERT-2026-0021" },
        ],
      },
    ],
  });
  incCat("bands");

  // --- SPECIAL TEST RECORD #7: BRIDAL NECKLACE (18,500 EGP = 4.25g * 4000 + 1,500) ---
  addFeaturedRecord({
    id: "prod_bridal_necklace_18500",
    slug: "layered-bridal-chain-21k",
    skuPrefix: "EG-NCK-001",
    cat: "necklaces",
    nameAr: "سلسلة وكوليه شبكه متعددة الطبقات",
    nameEn: "Layered 21K Bridal Chain Necklace",
    descAr: "سلسلة عيار 21 بطول 45 سم متدرجة الطبقات مع قفل جراد البحر المحكم.",
    descEn: "45 cm multi-layer 21K gold necklace finished with a secure lobster clasp.",
    karat: 21,
    style: "classic",
    workType: "per_unit",
    workValue: 150000, // 4.25g * 4000 (17,000) + 1,500 = 18,500 EGP!
    dimsAr: "الطول 45 سم • قابلة للتعديل حتى 48 سم",
    dimsEn: "Length 45 cm • Adjustable up to 48 cm",
    claspAr: "قفل جراد البحر (Lobster Clasp)",
    claspEn: "Lobster Clasp",
    imageUrl: "/images/cat-necklaces.jpg",
    gallery: ["/images/cat-necklaces.jpg", "/images/necklace-choker.jpg", "/images/necklace-layered.jpg"],
    featured: true,
    isNew: true,
    variants: [
      {
        id: "var_br_nck_45",
        sku: "EG-NCK-001-45",
        labelAr: "طول 45 سم",
        labelEn: "45 cm",
        lengthCm: 45,
        grossMicro: 4250,
        units: [
          { id: "unit_br_nck_1", code: "U-BR-NCK1", branchId: "br_seyouf", status: "available" },
          { id: "unit_br_nck_2", code: "U-BR-NCK2", branchId: "br_seyouf", status: "available" },
        ],
      },
    ],
  });
  incCat("necklaces");

  // --- SPECIAL TEST RECORD #8: BRIDAL EARRINGS (9,500 EGP = 2.125g * 4000 + 1,000) ---
  addFeaturedRecord({
    id: "prod_bridal_earrings_9500",
    slug: "filigree-drop-earrings-21k",
    skuPrefix: "EG-EAR-001",
    cat: "earrings",
    nameAr: "حلق متدلي نقش شرقي ناعم (زوج)",
    nameEn: "Delicate Filigree Drop Earrings (Pair)",
    descAr: "حلق متدلي عيار 21 بنقش شرقي دقيق. الوزن والسعر للزوج كاملًا.",
    descEn: "21K filigree drop earrings. Weight and price cover the full pair.",
    karat: 21,
    style: "oriental",
    pieceCount: 2,
    workType: "per_unit",
    workValue: 100000, // 2.125g * 4000 (8,500) + 1,000 = 9,500 EGP!
    claspAr: "مسمار أمان خلفي",
    claspEn: "Secure push-back post",
    imageUrl: "/images/cat-earrings.jpg",
    featured: true,
    isNew: true,
    variants: [
      {
        id: "var_br_ear_std",
        sku: "EG-EAR-001-PR",
        labelAr: "زوج كامل",
        labelEn: "Full Pair",
        grossMicro: 2125,
        units: [
          { id: "unit_br_ear_1", code: "U-BR-EAR1", branchId: "br_seyouf", status: "available" },
          { id: "unit_br_ear_2", code: "U-BR-EAR2", branchId: "br_seyouf", status: "available" },
        ],
      },
    ],
  });
  incCat("earrings");

  // --- SPECIAL TEST RECORD #9: BRIDAL BRACELET 15,000 EGP (3.5g * 4000 + 1,000) ---
  addFeaturedRecord({
    id: "prod_bridal_bracelet_15k",
    slug: "herringbone-bracelet-15k",
    skuPrefix: "EG-BRC-001",
    cat: "bracelets",
    nameAr: "إسورة هيرنجبون انسيابية عيار 21",
    nameEn: "Fluid Herringbone Bracelet 21K",
    descAr: "إسورة مسطحة لامعة عيار 21 مثالية لتكملة الشبكة ضمن ميزانية 100 ألف.",
    descEn: "Sleek 21K herringbone bracelet ideal for completing a 100K bridal budget.",
    karat: 21,
    style: "soft",
    workType: "per_unit",
    workValue: 100000, // 3.5g * 4000 (14,000) + 1,000 = 15,000 EGP!
    imageUrl: "/images/bracelet-herringbone.jpg",
    gallery: ["/images/bracelet-herringbone.jpg", "/images/cat-bracelets.jpg"],
    featured: true,
    variants: [
      {
        id: "var_br_brc_15k",
        sku: "EG-BRC-001-18",
        labelAr: "مقاس 18 سم",
        labelEn: "18 cm",
        lengthCm: 18,
        grossMicro: 3500,
        units: [
          { id: "unit_br_brc_15k_1", code: "U-BR-BRC15", branchId: "br_seyouf", status: "available" },
        ],
      },
    ],
  });
  incCat("bracelets");

  // --- SPECIAL TEST RECORD #10: BRIDAL BRACELET 17,000 EGP (swap causes +1,000 overage!) ---
  addFeaturedRecord({
    id: "prod_bridal_bracelet_17k",
    slug: "tennis-bracelet-17k",
    skuPrefix: "EG-BRC-002",
    cat: "bracelets",
    nameAr: "إسورة تنس فاخرة مرصعة بالفصوص",
    nameEn: "Luxury Stone-Set Tennis Bracelet",
    descAr: "إسورة تنس لامعة عيار 21 — عند استبدالها بإسورة 15,000 في شبكة 100 ألف يظهر تجاوز 1,000 ج.م.",
    descEn: "Sparkling 21K tennis bracelet — swapping into the 100K demo set demonstrates the +1,000 EGP over-budget alert.",
    karat: 21,
    style: "luxury",
    workType: "per_unit",
    workValue: 100000, // 4.0g * 4000 (16,000) + 1,000 = 17,000 EGP!
    imageUrl: "/images/bracelet-tennis.jpg",
    gallery: ["/images/bracelet-tennis.jpg", "/images/cat-bracelets.jpg"],
    featured: true,
    isNew: true,
    variants: [
      {
        id: "var_br_brc_17k",
        sku: "EG-BRC-002-18",
        labelAr: "مقاس 18 سم",
        labelEn: "18 cm",
        lengthCm: 18,
        grossMicro: 4000,
        units: [
          { id: "unit_br_brc_17k_1", code: "U-BR-BRC17", branchId: "br_seyouf", status: "available" },
        ],
      },
    ],
  });
  incCat("bracelets");

  // --- SPECIAL TEST RECORD #11: INDIVISIBLE FULL BRIDAL SET (linked to inner units!) ---
  addFeaturedRecord({
    id: "prod_indivisible_set",
    slug: "palace-complete-bridal-set",
    skuPrefix: "EG-SET-001",
    cat: "sets",
    nameAr: "طقم شبكة القصر الكامل (غير قابل للتجزئة)",
    nameEn: "Palace Complete Bridal Set (Indivisible)",
    descAr: "طقم شبكة متكامل يضم عقدًا وحلقًا متدليًا ويُحجز كمجموعة واحدة مترابطة لمنع حجز أي قطعة داخله مرتين.",
    descEn: "Complete indivisible bridal suite linked to its underlying component units to prevent double-booking.",
    karat: 21,
    style: "luxury",
    isIndivisibleSet: true,
    pieceCount: 2,
    workType: "per_gram",
    workValue: 22000,
    imageUrl: "/images/cat-sets.jpg",
    gallery: ["/images/cat-sets.jpg", "/images/hero-bridal-mobile.jpg"],
    featured: true,
    isBestseller: true,
    variants: [
      {
        id: "var_set_001",
        sku: "EG-SET-001-FULL",
        labelAr: "طقم كامل (عقد + حلق)",
        labelEn: "Complete Set (Necklace + Earrings)",
        grossMicro: 24500,
        units: [
          { id: "unit_set_001", code: "U-SET-001", branchId: "br_seyouf", status: "available", cert: "EG-CERT-2026-S01" },
        ],
      },
    ],
  });
  incCat("sets");

  // Link the indivisible set to unit_br_nck_1 and unit_br_ear_1 so double-hold conflict is REAL!
  db.prepare("INSERT OR IGNORE INTO unit_components (set_product_id, component_unit_id) VALUES (?, ?)").run("prod_indivisible_set", "unit_br_nck_1");
  db.prepare("INSERT OR IGNORE INTO unit_components (set_product_id, component_unit_id) VALUES (?, ?)").run("prod_indivisible_set", "unit_br_ear_1");

  // --- SPECIAL TEST RECORD #12: SUPPLIER ALL-INCLUSIVE BULLION BAR (NO DOUBLE WORKMANSHIP!) ---
  addFeaturedRecord({
    id: "prod_bar_allin_10g",
    slug: "gold-bar-10g-all-inclusive",
    skuPrefix: "EG-BAR-001",
    cat: "bars",
    nameAr: "سبيكة ذهب صافي 10 جم — عيار 24 (سعر شامل)",
    nameEn: "10g Pure Gold Bar 24K (All-Inclusive)",
    descAr: "سبيكة 999.9 مغلفة بشهادة ومعتمدة من المورد بسعر شامل للمصنعية والهامش المضمّن — لا تُضاف مصنعية مرة ثانية.",
    descEn: "Sealed 999.9 fine gold bar priced supplier all-inclusive with zero duplicate workmanship added.",
    karat: 24,
    isStandardQty: true,
    supplierAllInclusive: true,
    workType: "included",
    workValue: 0,
    dimsAr: "نقاء 999.9 • وزن صافي 10.00 جم • غلاف محكم الغلق",
    dimsEn: "999.9 purity • 10.00g net weight • Sealed assay blister",
    imageUrl: "/images/cat-bars.svg",
    featured: true,
    isBestseller: true,
    variants: [
      {
        id: "var_bar_10g",
        sku: "EG-BAR-001-10G",
        labelAr: "10 جم • عيار 24 • شامل",
        labelEn: "10g • 24K • All-in",
        grossMicro: 10000,
        units: [{ id: "unit_bar_10g", code: "BATCH-BAR-10G", branchId: "br_seyouf", status: "available", qty: 18, cert: "ASSAY-9999-DEMO" }],
      },
    ],
  });
  incCat("bars");

  // --- FILL REMAINING DESIGNS TO REACH EXACTLY 120! ---
  let globalIdx = 13;
  for (const cat of SEED_CATEGORIES) {
    const remaining = cat.count - (addedPerCat[cat.slug] ?? 0);
    for (let i = 0; i < remaining; i++) {
      const adj = ARABIC_ADJECTIVES[(globalIdx + i) % ARABIC_ADJECTIVES.length];
      const numStr = String((addedPerCat[cat.slug] ?? 0) + i + 1).padStart(3, "0");
      const skuPrefix = `EG-${cat.skuCode}-${numStr}`;
      const id = `prod_${cat.slug}_${numStr}`;
      const slug = `${cat.slug}-${adj[1].toLowerCase().replace(/[^a-z]/g, "")}-${numStr}`;
      const isBullion = cat.group_type === "bullion";
      const karat =
        cat.slug === "bars" ? 24 : cat.slug === "coins" ? 21 : [21, 21, 18, 21, 18, 14][globalIdx % 6];
      const color = isBullion ? "yellow" : COLORS[globalIdx % 3];
      const style = isBullion ? "classic" : STYLES[globalIdx % STYLES.length];

      // Weight ranges appropriate per category
      let grossMicro = 4000;
      let pieceCount = 1;
      const isStandardQty = isBullion;
      let workType: "per_gram" | "per_unit" | "included" = isBullion ? "per_gram" : "per_gram";
      let workValue = 18000;
      let img = cat.image_url;
      let labelAr = "";
      let labelEn = "";
      let nameAr = "";
      let nameEn = "";

      if (cat.slug === "rings") {
        grossMicro = Math.round((2.6 + rand() * 5.4) * 10) * 100;
        workValue = karat === 18 ? 27000 : 21000;
        img = RING_IMAGES[i % RING_IMAGES.length];
        nameAr = `خاتم ${adj[0]} ${karat === 21 ? "منقوش" : "ناعم"} عيار ${karat}`;
        nameEn = `${adj[1]} ${karat}K Gold Ring`;
        labelAr = `مقاس ${15 + (i % 6)}`;
        labelEn = `Size ${15 + (i % 6)}`;
      } else if (cat.slug === "bands") {
        grossMicro = Math.round((3.0 + rand() * 4.0) * 10) * 100;
        workValue = 16000;
        img = BAND_IMAGES[i % BAND_IMAGES.length];
        nameAr = `دبلة ${adj[0]} كلاسيك عيار ${karat}`;
        nameEn = `${adj[1]} Classic ${karat}K Band`;
        labelAr = `مقاس ${16 + (i % 6)}`;
        labelEn = `Size ${16 + (i % 6)}`;
      } else if (cat.slug === "necklaces") {
        grossMicro = Math.round((3.5 + rand() * 9.0) * 10) * 100;
        workValue = 20000;
        img = NECKLACE_IMAGES[i % NECKLACE_IMAGES.length];
        nameAr = `سلسلة ${adj[0]} فاخرة عيار ${karat}`;
        nameEn = `${adj[1]} ${karat}K Gold Necklace`;
        labelAr = `طول ${[42, 45, 50][i % 3]} سم`;
        labelEn = `${[42, 45, 50][i % 3]} cm`;
      } else if (cat.slug === "bangles") {
        pieceCount = i % 3 === 0 ? 3 : 1;
        grossMicro = Math.round((pieceCount === 3 ? 21 + rand() * 8 : 6.5 + rand() * 5.0) * 10) * 100;
        workValue = 15000;
        img = BANGLE_IMAGES[i % BANGLE_IMAGES.length];
        nameAr = pieceCount === 3 ? `طقم 3 غوايش ${adj[0]} عيار ${karat}` : `غويشة ${adj[0]} منقوشة عيار ${karat}`;
        nameEn = pieceCount === 3 ? `${adj[1]} Trio ${karat}K Bangles (3 Pcs)` : `${adj[1]} Engraved ${karat}K Bangle`;
        labelAr = `قطر ${[58, 60, 62][i % 3]} مم (${pieceCount === 3 ? "3 قطع" : "قطعة واحدة"})`;
        labelEn = `${[58, 60, 62][i % 3]} mm (${pieceCount} pc${pieceCount > 1 ? "s" : ""})`;
      } else if (cat.slug === "bracelets") {
        grossMicro = Math.round((3.0 + rand() * 6.5) * 10) * 100;
        workValue = 22000;
        img = BRACELET_IMAGES[i % BRACELET_IMAGES.length];
        nameAr = `إسورة ${adj[0]} عيار ${karat}`;
        nameEn = `${adj[1]} ${karat}K Bracelet`;
        labelAr = `طول ${[17, 18, 19][i % 3]} سم`;
        labelEn = `${[17, 18, 19][i % 3]} cm`;
      } else if (cat.slug === "earrings") {
        pieceCount = 2;
        grossMicro = Math.round((1.8 + rand() * 4.5) * 10) * 100;
        workValue = 21000;
        img = "/images/cat-earrings.jpg";
        nameAr = `حلق ${adj[0]} عيار ${karat} (زوج)`;
        nameEn = `${adj[1]} ${karat}K Earrings (Pair)`;
        labelAr = "زوج كامل";
        labelEn = "Full Pair";
      } else if (cat.slug === "pendants") {
        grossMicro = Math.round((1.2 + rand() * 3.8) * 10) * 100;
        workValue = 25000;
        img = "/images/cat-pendants.jpg";
        nameAr = `دلاية ${adj[0]} عيار ${karat} (بدون سلسلة)`;
        nameEn = `${adj[1]} ${karat}K Pendant (Chain Not Included)`;
        labelAr = "دلاية منفردة";
        labelEn = "Pendant Only";
      } else if (cat.slug === "sets") {
        pieceCount = 4;
        grossMicro = Math.round((18 + rand() * 24) * 10) * 100;
        workValue = 21000;
        img = "/images/cat-sets.jpg";
        nameAr = `طقم ${adj[0]} للشبكة عيار ${karat}`;
        nameEn = `${adj[1]} ${karat}K Bridal Suite`;
        labelAr = "طقم 4 قطع";
        labelEn = "4-Piece Set";
      } else if (cat.slug === "anklets") {
        grossMicro = Math.round((2.2 + rand() * 3.2) * 10) * 100;
        workValue = 24000;
        img = "/images/cat-anklets.jpg";
        nameAr = `خلخال ${adj[0]} ناعم عيار ${karat}`;
        nameEn = `${adj[1]} Fine ${karat}K Anklet`;
        labelAr = "طول 24 سم";
        labelEn = "24 cm";
      } else if (cat.slug === "bars") {
        const barWeights = [1, 2.5, 5, 15.55, 20, 31.1, 50, 100, 1, 5, 10, 20];
        const w = barWeights[i % barWeights.length];
        grossMicro = Math.round(w * 1000);
        workType = i % 2 === 0 ? "per_gram" : "included";
        workValue = workType === "per_gram" ? (w <= 5 ? 8500 : 6200) : 0;
        img = "/images/cat-bars.svg";
        nameAr = `سبيكة ذهب ${w} جم — عيار 24 (${workType === "included" ? "شامل" : "مصنعية مفصلة"})`;
        nameEn = `${w}g Fine Gold Bar 24K`;
        labelAr = `${w} جم • نقاء 999.9`;
        labelEn = `${w}g • 999.9 Fine`;
      } else if (cat.slug === "coins") {
        const coinDefs = [
          { w: 8, ar: "جنيه ذهب كامل", en: "Full Gold Sovereign Coin" },
          { w: 4, ar: "نصف جنيه ذهب", en: "Half Gold Sovereign Coin" },
          { w: 2, ar: "ربع جنيه ذهب", en: "Quarter Gold Sovereign Coin" },
          { w: 8, ar: "جنيه ذهب مغلف هدية", en: "Gift-Wrapped Gold Coin" },
          { w: 4, ar: "نصف جنيه ذهب مغلف", en: "Assayed Half Gold Coin" },
          { w: 2, ar: "ربع جنيه ذهب مولود", en: "Baby Gift Quarter Coin" },
          { w: 16, ar: "جنيهين ذهب (مجموعة)", en: "Double Gold Sovereign Pack" },
          { w: 8, ar: "جنيه ذهب إصدار القصر", en: "Palace Edition Gold Coin" },
        ];
        const cd = coinDefs[i % coinDefs.length];
        grossMicro = cd.w * 1000;
        workValue = 7500;
        img = "/images/cat-coins.svg";
        nameAr = `${cd.ar} (${cd.w} جم) عيار 21`;
        nameEn = `${cd.en} (${cd.w}g) 21K`;
        labelAr = `${cd.w} جم • عيار 21`;
        labelEn = `${cd.w}g • 21K`;
      }

      const stonesMinor = !isBullion && i % 4 === 0 ? 45000 : 0;
      const nonGoldMicro = stonesMinor > 0 ? 150 : 0;
      const branchId = i === remaining - 1 && cat.slug === "pendants" ? "br_sandbox" : "br_seyouf";
      const unitStatus = branchId === "br_sandbox" ? "in_transfer" : "available";

      addFeaturedRecord({
        id,
        slug,
        skuPrefix,
        cat: cat.slug,
        nameAr,
        nameEn,
        descAr: isBullion
          ? `${nameAr} بوزن فعلي موثّق ومغلف للحفظ وإعادة البيع وفق سياسة الفرع المعتمدة.`
          : `${nameAr} من تشكيلة قصر مجوهرات إيهاب وأخواته. تفاصيل الوزن والمصنعية واضحة بالكامل قبل إتمام الشراء.`,
        descEn: isBullion
          ? `${nameEn} sealed with verified net weight and transparent resale terms.`
          : `${nameEn} from Ehab Gold Palace collection with full transparent weight and workmanship breakdown.`,
        karat,
        color,
        style,
        occasions: isBullion ? "investment,gift" : i % 2 === 0 ? "bridal,gift" : "everyday,gift",
        isStandardQty,
        supplierAllInclusive: workType === "included",
        workType,
        workValue,
        stonesMinor,
        pieceCount,
        imageUrl: img,
        featured: i === 0,
        isNew: i < 2,
        isBestseller: i === 1,
        variants: [
          {
            id: `var_${cat.slug}_${numStr}_a`,
            sku: `${skuPrefix}-A`,
            labelAr,
            labelEn,
            sizeValue: ["rings", "bands"].includes(cat.slug) ? 15 + (i % 6) : null,
            lengthCm: ["necklaces", "bracelets", "anklets"].includes(cat.slug) ? 45 : null,
            color,
            grossMicro,
            nonGoldMicro,
            units: [
              {
                id: `unit_${cat.slug}_${numStr}_1`,
                code: `U-${cat.skuCode}-${numStr}`,
                branchId,
                status: unitStatus,
                qty: isStandardQty ? 12 : 1,
                cert: `EG-CERT-${cat.skuCode}-${numStr}`,
              },
            ],
          },
        ],
      });

      globalIdx++;
    }
  }

  // 8. Educational Learn Articles (/learn)
  const insArt = db.prepare(`
    INSERT INTO learn_articles (slug, title_ar, title_en, excerpt_ar, excerpt_en, body_ar, body_en, author, reviewed_at, category_tag)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const articles = [
    {
      slug: "karat-18-vs-21-vs-24",
      titleAr: "الفرق بين عيار 24 و21 و18 — أيهما يناسبك؟",
      titleEn: "24K vs 21K vs 18K Gold — Which Should You Choose?",
      excerptAr: "نسبة النقاء والصلابة والاستخدام اليومي في المشغولات والشبكة والادخار.",
      excerptEn: "Purity ratio, durability, and best use across jewelry, bridal sets, and savings.",
      bodyAr: "عيار 24 يعني ذهبًا صافيًا بنسبة نقاء 99.9% تقريبًا، وهو الأنسب للسبائك لأنه لين نسبيًا للمشغولات الدقيقة. عيار 21 (87.5% ذهب) هو الأكثر انتشارًا في الشبكة والغوايش والدبل المصرية لتوازنه بين اللون الغني والصلابة. عيار 18 (75% ذهب) يتميز بمتانته العالية وألوانه المتنوعة (الأصفر والأبيض والوردي) مما يجعله مثاليًا للخواتم الحديثة والفصوص.",
      bodyEn: "24K gold is ~99.9% pure and best suited for investment bars. 21K (87.5% gold) is Egypt's signature balance of rich color and strength for bridal suites and bangles. 18K (75% gold) offers high durability and color versatility (yellow, white, rose) ideal for modern stone-set jewelry.",
      tag: "أساسيات الذهب",
    },
    {
      slug: "how-to-read-gold-invoice",
      titleAr: "إزاي تقرأ فاتورة الذهب وتفهم كل جنيه بتدفعه؟",
      titleEn: "How to Read a Gold Invoice Line by Line",
      excerptAr: "تعرف على الوزن الإجمالي، وزن الفصوص، سعر الجرام المباشر، المصنعية والضريبة.",
      excerptEn: "Understand gross weight, stone deductions, direct karat rate, workmanship, and tax.",
      bodyAr: "توضح الفاتورة الشفافة في قصر إيهاب خمسة عناصر مستقلة: (1) الوزن الإجمالي للقطعة ومقدار الفصوص غير الذهبية إن وُجدت، (2) سعر جرام العيار لحظة الإصدار دون مضاعفة النقاء مرتين، (3) قيمة المصنعية وطريقة حسابها، (4) قيمة الفصوص والرسوم الإضافية والضريبة، (5) أي خصم على المصنعية فقط وأي عربون مُسوّى مسبقًا.",
      bodyEn: "A transparent invoice separates five items: gross vs. billable gold weight after deducting non-gold stones, direct karat sell rate, workmanship rule, separate stones/fees/tax, and workmanship-only discounts plus any applied deposits.",
      tag: "التسعير",
    },
    {
      slug: "choose-egyptian-shabka",
      titleAr: "دليل اختيار الشبكة المصرية ضمن ميزانيتك",
      titleEn: "Guide to Building Your Egyptian Bridal Shabka",
      excerptAr: "كيف توزّع الميزانية بين الدبل وخاتم الخطوبة والسلسلة والحلق والإسورة.",
      excerptEn: "How to allocate your budget across bands, engagement ring, necklace, earrings, and bracelet.",
      bodyAr: "ابدأ بتحديد الأولويات الأساسية: الدبلتان أولًا ثم خاتم الخطوبة، ثم وزّع باقي الميزانية بين السلسلة والحلق والإسورة. في أداة «كوّني شبكتك» يمكنك تثبيت القطع المفضلة وتبديل الباقي مع رؤية فرق السعر والجرامات فورًا قبل حجز جلسة التجربة بالفرع.",
      bodyEn: "Start with essentials—wedding bands and engagement ring—then balance remaining budget across necklace, earrings, and bracelet. Use our Bridal Builder to pin favorites and preview price and gram deltas instantly.",
      tag: "الشبكة",
    },
    {
      slug: "bars-vs-coins",
      titleAr: "الفرق بين السبيكة والجنيه الذهب عند الادخار",
      titleEn: "Gold Bars vs. Sovereign Coins for Saving",
      excerptAr: "قارن العيار، سهولة البيع الجزئي، الغلاف المحكم وتكلفة الجرام النهائية.",
      excerptEn: "Compare purity, liquidity in smaller fractions, assay seals, and all-in per-gram cost.",
      bodyAr: "السبائك غالبًا بعيار 24 (999.9) وتوفر تنوعًا كبيرًا في الأوزان مع أقل تكلفة للجرام في الأوزان الكبيرة. الجنيهات الذهبية بعيار 21 (8 جم للجنيه الكامل) شائعة في الهدايا والمناسبات ويسهل بيع أجزائها (نصف وربع جنيه).",
      bodyEn: "Gold bars are typically 24K (999.9) with lower per-gram cost on larger weights. Sovereign coins are 21K (8g full, 4g half, 2g quarter) offering familiar gifting units and flexible partial resale.",
      tag: "الاستثمار",
    },
  ];
  for (const a of articles) {
    insArt.run(a.slug, a.titleAr, a.titleEn, a.excerptAr, a.excerptEn, a.bodyAr, a.bodyEn, "فريق التحرير — قصر إيهاب (محتوى عرض)", "2026-12-29", a.tag);
  }

  // 9. Policies (/policies/{slug})
  const insPol = db.prepare(`
    INSERT INTO policy_versions (slug, version, effective_date, title_ar, title_en, body_ar, body_en)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const policies = [
    {
      slug: "pricing",
      titleAr: "سياسة التسعير وصلاحية العروض",
      titleEn: "Pricing & Quote Validity Policy",
      bodyAr: "الأسعار المعروضة في الكتالوج استرشادية وتتبع آخر تحديث منشور. عند الوصول لمراجعة الطلب يصدر الخادم عرض سعر مؤقتًا بصلاحية 5 دقائق بتوقيت الخادم. السلة وحدها لا تثبت السعر ولا تحجز المخزون. نسخة العرض التجريبي هذه لا تمثل أسعار تداول ملزمة.",
      bodyEn: "Catalog prices are indicative. At checkout review, the server issues a 5-minute quote anchored to server UTC time. A cart alone does not lock stock or price. Demo prices are non-binding.",
    },
    {
      slug: "deposits-bookings",
      titleAr: "سياسة المواعيد والحجز بعربون",
      titleEn: "Appointments & Deposit Hold Policy",
      bodyAr: "الزيارة العامة تضمن وقتًا مع موظف الفرع فقط ولا تحجز قطعة أو سعرًا. تجربة القطعة أو الشبكة تخصص الوحدة المتاحة حسب تأكيد الفرع. الحجز بعربون يُطبق مرة واحدة على الفاتورة النهائية، وتظل حالة رد العربون منفصلة عند الإلغاء وفق العقد المعتمد قبل الدفع.",
      bodyEn: "General visits reserve staff time only. Piece try-ons allocate confirmed units for the appointment window. Deposits are applied exactly once upon conversion to an order; refund states remain distinct from cancellation.",
    },
    {
      slug: "returns",
      titleAr: "سياسة الاستبدال والاسترجاع والفحص",
      titleEn: "Returns, Exchanges & Inspection Policy",
      bodyAr: "يُفصل بين عيب التصنيع وتغيير المقاس وإعادة بيع الذهب القديم. تُفحص كل قطعة مرتجعة (الوزن، الحالة، الشهادة) داخل مخزون معزول قبل إتاحتها مجددًا. عند وجود خصم موزع يُحسب الاسترداد الجزئي بدقة ولا يتجاوز المبلغ المسدد فعليًا.",
      bodyEn: "Manufacturing defects, resizing, and old-gold buybacks are treated as separate workflows. Returned units enter quarantine inspection before restocking. Partial refunds preserve proportional coupon allocations.",
    },
    {
      slug: "shipping",
      titleAr: "سياسة التوصيل والتأمين والاستلام من الفرع",
      titleEn: "Delivery, Insurance & Branch Pickup Policy",
      bodyAr: "يُتاح الشحن المؤمّن داخل المناطق المغطاة فقط وضمن سقف التغطية المعتمد (150,000 ج.م في إعدادات العرض). لا يُعرض موعد استلام بالفرع قبل جاهزية القطعة وفحصها فعليًا. تُحجب تفاصيل المحتوى الثمين عن الغلاف الخارجي للشحنة.",
      bodyEn: "Insured delivery is limited to covered regions within the approved coverage cap (150,000 EGP demo setting). Branch pickups require physical readiness checks. Outer packaging never discloses precious contents.",
    },
    {
      slug: "privacy",
      titleAr: "سياسة الخصوصية وحماية البيانات",
      titleEn: "Privacy & Data Protection Policy",
      bodyAr: "نجمع الحد الأدنى من البيانات لإتمام الطلب أو الحجز. روابط مشاركة الشبكة والمفضلة عشوائية ومحدودة الصلاحية وقابلة للإلغاء وتستبعد الأسعار والميزانية من استجابة الخادم عند إخفائها. لا نخزن أرقام بطاقات بنكية كاملة.",
      bodyEn: "We minimize collected personal data. Share links are random, expiring, revocable, and redact hidden prices/budgets server-side. Full payment card numbers are never stored.",
    },
    {
      slug: "terms",
      titleAr: "الشروط والأحكام",
      titleEn: "Terms & Conditions",
      bodyAr: "هذه نسخة تجريبية لمنصة قصر مجوهرات إيهاب وأخواته (EHAB GOLD). جميع الأسعار والمنتجات والمدفوعات للعرض فقط ولا يترتب عليها أي التزام مالي أو بيع فعلي حتى اعتماد بوابة الإطلاق الحقيقية.",
      bodyEn: "This is a demonstration environment for EHAB GOLD. All products, prices, and simulated payments are strictly for showcase with no real financial obligation until launch approval.",
    },
  ];
  for (const p of policies) {
    insPol.run(p.slug, "v1.0-demo", "2026-12-29", p.titleAr, p.titleEn, p.bodyAr, p.bodyEn);
  }

  // 10. Sample booking so Admin Calendar immediately looks alive
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  db.prepare(`
    INSERT OR IGNORE INTO bookings
    (id, booking_number, access_token, owner_token, branch_id, service_type, slot_date, slot_time, duration_min, status, contact_name, contact_phone, attendees, notes, deposit_minor, deposit_status, items_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'br_seyouf', 'bridal_tryon', ?, '17:00', 60, 'confirmed', ?, '+201001234567', 3, 'جلسة عرض تجريبية لاختيار شبكة ضمن ميزانية 100 ألف', 200000, 'paid', ?, ?, ?)
  `).run(
    "bkg_demo_001",
    "BK-2026-1001",
    crypto.randomBytes(10).toString("hex"),
    "usr_usr_customer",
    tomorrow,
    "نورهان حسن (عرض)",
    JSON.stringify([
      { productId: "prod_bridal_bands_32k", variantId: "var_band_pair_std", titleAr: "زوج دبل منقوشة ملكي" },
      { productId: "prod_pricing_ring", variantId: "var_pr_17", titleAr: "خاتم سوليتر كلاسيك" },
    ]),
    now,
    now
  );

  // Sample audit entry
  db.prepare(`
    INSERT INTO audit_log (id, actor_id, actor_role, branch_id, action, entity_type, entity_id, reason, created_at)
    VALUES (?, 'usr_admin', 'admin', 'br_seyouf', 'SEED_INITIALIZED', 'system', 'demo', 'Deterministic seed with 120 designs across 11 categories', ?)
  `).run(newId("aud"), now);

  const finalCount = (db.prepare("SELECT COUNT(*) as c FROM products").get() as { c: number }).c;
  return { skipped: false, productsCount: finalCount };
}

// Run when invoked directly via CLI: `npx tsx src/lib/seed.ts`
if (typeof process !== "undefined" && process.argv[1] && process.argv[1].endsWith("seed.ts")) {
  const force = process.argv.includes("--reset");
  const res = runSeed({ forceReset: force });
  console.log("Seed result:", res);
}
