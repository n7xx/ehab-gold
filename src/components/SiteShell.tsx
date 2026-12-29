"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Search,
  Heart,
  ShoppingBag,
  User,
  Scale,
  Home,
  LayoutGrid,
  Sparkles,
  ChevronDown,
  AlertTriangle,
  Globe,
  ShieldCheck,
} from "lucide-react";
import { BrandEmblem } from "./BrandEmblem";
import { useStore } from "./StoreProvider";
import { formatMarketTime, formatMoney, getMarket, type Locale, type MarketCode } from "@/lib/format";

interface TickerRate {
  sell_24_minor: number;
  sell_21_minor: number;
  sell_18_minor: number;
  pound_sell_minor: number;
  status: string;
  recorded_at: string;
}

export function SiteShell({
  marketCode,
  locale,
  rate,
  children,
}: {
  marketCode: MarketCode;
  locale: Locale;
  rate: TickerRate;
  children: React.ReactNode;
}) {
  const isAr = locale === "ar";
  const base = `/${marketCode}/${locale}`;
  const market = getMarket(marketCode);
  const router = useRouter();
  const pathname = usePathname();
  const { cartCount, wishlist, compareIds } = useStore();

  const [megaOpen, setMegaOpen] = useState(false);
  const [searchQ, setSearchQ] = useState("");
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  // Sync HTML dir/lang dynamically on client navigation
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = isAr ? "rtl" : "ltr";
  }, [locale, isAr]);

  // Escape closes mega-menu and returns focus to trigger
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (megaOpen) {
          setMegaOpen(false);
          triggerRef.current?.focus();
        }
        if (mobileSearchOpen) setMobileSearchOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [megaOpen, mobileSearchOpen]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQ.trim();
    if (!q) {
      router.push(`${base}/shop`);
      return;
    }
    setMobileSearchOpen(false);
    router.push(`${base}/search?q=${encodeURIComponent(q)}`);
  };

  // Preserve exact same path when switching AR <-> EN
  const altLocale: Locale = isAr ? "en" : "ar";
  const switchLangPath = pathname.replace(`/${marketCode}/${locale}`, `/${marketCode}/${altLocale}`) || `/${marketCode}/${altLocale}`;

  const altMarket: MarketCode = marketCode === "eg" ? "sa" : "eg";
  const switchMarketPath = pathname.replace(`/${marketCode}/${locale}`, `/${altMarket}/${locale}`) || `/${altMarket}/${locale}`;

  const mul = market.rateMultiplierFromEgp;
  const display24 = Math.round(rate.sell_24_minor * mul);
  const display21 = Math.round(rate.sell_21_minor * mul);
  const display18 = Math.round(rate.sell_18_minor * mul);
  const displayPound = Math.round(rate.pound_sell_minor * mul);

  return (
    <>
      <a href="#main-content" className="skip-link">
        {isAr ? "انتقل إلى المحتوى الرئيسي" : "Skip to main content"}
      </a>

      {/* Demo Environment Banner (Required by Section 02) */}
      <div className="demo-ribbon" role="note">
        <span className="demo-ribbon-tag">
          <AlertTriangle size={13} aria-hidden="true" />
          {isAr
            ? "نسخة تجريبية • المنتجات والأسعار والمدفوعات للعرض فقط"
            : "Demo Mode • Products, prices & payments are for showcase only"}
        </span>
        <div className="demo-ribbon-links">
          {market.demoOnly && (
            <span className="badge badge-gold">
              {isAr ? "سوق توسّع تجريبي (الشحن غير مفعّل)" : "Preview Market (Shipping disabled)"}
            </span>
          )}
          <Link href="/admin">{isAr ? "لوحة الإدارة" : "Admin Console"}</Link>
          <Link href={`${base}/pricing-methodology`}>{isAr ? "منهجية التسعير" : "Pricing Rules"}</Link>
        </div>
      </div>

      {/* Top Gold Price Ticker Bar */}
      <div className="price-ticker-bar">
        <div className="container price-ticker-inner">
          <div className="ticker-items" aria-label={isAr ? "أسعار الذهب الاسترشادية" : "Indicative gold rates"}>
            <span className="ticker-item">
              <span className={`ticker-status-dot ${rate.status === "live" ? "live" : "stale"}`} />
              <strong>
                {rate.status === "paused"
                  ? isAr ? "تسعير متوقف مؤقتًا" : "Rates Paused"
                  : rate.status === "live"
                    ? isAr ? "سعر السوق المصري • البيع للمستهلك" : "Egyptian market • Retail Sell"
                    : rate.status === "stale"
                      ? isAr ? "السعر قديم • جار التحديث" : "Stale • Refreshing"
                      : isAr ? "سعر تجريبي • البيع للمستهلك" : "Demo • Retail Sell"}
              </strong>
            </span>
            <span className="ticker-item">
              <span className="ticker-karat">24K</span>
              <bdi className="tabular">{formatMoney(display24, locale, market.currency)}</bdi>
            </span>
            <span className="ticker-item">
              <span className="ticker-karat">21K</span>
              <bdi className="tabular">{formatMoney(display21, locale, market.currency)}</bdi>
            </span>
            <span className="ticker-item">
              <span className="ticker-karat">18K</span>
              <bdi className="tabular">{formatMoney(display18, locale, market.currency)}</bdi>
            </span>
            <span className="ticker-item">
              <span className="ticker-karat">{isAr ? "الجنيه" : "Coin"}</span>
              <bdi className="tabular">{formatMoney(displayPound, locale, market.currency)}</bdi>
            </span>
          </div>
          <div className="ticker-meta">
            <span className="desktop-only text-xs">
              {isAr ? "آخر تحديث:" : "Updated:"}{" "}
              <bdi suppressHydrationWarning>
                {formatMarketTime(rate.recorded_at, locale, market.timezone, false)}
              </bdi>
            </span>
            <Link href={`${base}/prices`} className="ticker-link">
              {isAr ? "كل الأسعار" : "All Prices"}
            </Link>
          </div>
        </div>
      </div>

      {/* Main Header */}
      <header className="site-header">
        <div className="container header-main">
          <Link href={base} className="brand-mark" aria-label={isAr ? "قصر مجوهرات إيهاب وأخواته — الرئيسية" : "EHAB GOLD Home"}>
            <span className="brand-emblem">
              <BrandEmblem size={38} />
            </span>
            <span className="brand-text">
              <span className="brand-name-ar">قصر مجوهرات إيهاب</span>
              <span className="brand-name-en">EHAB GOLD</span>
            </span>
          </Link>

          <form onSubmit={handleSearch} className="header-search-form" role="search">
            <input
              type="search"
              className="header-search-input"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder={
                isAr
                  ? "ابحثي: خاتم ٢١ مقاس ١٧ تحت ٣٠ ألف..."
                  : "Search: 21k ring size 17 under 30k..."
              }
              aria-label={isAr ? "بحث ذكي في الكتالوج" : "Smart catalog search"}
            />
            <button type="submit" className="header-search-btn" aria-label={isAr ? "ابحث" : "Search"}>
              <Search size={18} />
            </button>
          </form>

          <div className="header-actions">
            <button
              type="button"
              className="icon-action mobile-search-btn"
              onClick={() => setMobileSearchOpen((v) => !v)}
              aria-label={isAr ? "بحث" : "Search"}
              aria-expanded={mobileSearchOpen}
              data-mobile-search="true"
            >
              <Search size={20} />
            </button>

            <Link href={switchLangPath} className="lang-switch-btn" aria-label="Switch language">
              {isAr ? "EN" : "عربي"}
            </Link>

            <Link
              href={switchMarketPath}
              className="icon-action desktop-only"
              title={isAr ? "تبديل السوق (مصر / السعودية تجريبي)" : "Switch market (EG / SA preview)"}
            >
              <Globe size={17} />
              <span>{marketCode.toUpperCase()}</span>
            </Link>

            <Link href={`${base}/compare`} className="icon-action desktop-only" aria-label={isAr ? "المقارنة" : "Compare"}>
              <Scale size={19} />
              {compareIds.length > 0 && <span className="action-badge">{compareIds.length}</span>}
            </Link>

            <Link href={`${base}/wishlist`} className="icon-action" aria-label={isAr ? "المفضلة" : "Wishlist"}>
              <Heart size={19} />
              {wishlist.length > 0 && <span className="action-badge">{wishlist.length}</span>}
            </Link>

            <Link href={`${base}/account`} className="icon-action desktop-only" aria-label={isAr ? "حسابي" : "Account"}>
              <User size={19} />
            </Link>

            <Link href={`${base}/cart`} className="icon-action" aria-label={isAr ? "السلة" : "Cart"}>
              <ShoppingBag size={19} />
              {cartCount > 0 && <span className="action-badge">{cartCount}</span>}
              <span className="desktop-only">{isAr ? "السلة" : "Bag"}</span>
            </Link>
          </div>
        </div>

        {/* Mobile collapsible search */}
        {mobileSearchOpen && (
          <div className="container" style={{ paddingBottom: 12 }}>
            <form onSubmit={handleSearch} className="flex gap-2">
              <input
                type="search"
                className="header-search-input"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder={isAr ? "دبله ٢١ أو رمز EG-RNG-001..." : "Search rings, bands, SKU..."}
                autoFocus
              />
              <button type="submit" className="btn btn-primary btn-sm">
                {isAr ? "بحث" : "Go"}
              </button>
            </form>
          </div>
        )}

        {/* Primary Desktop Navigation */}
        <nav className="primary-nav" aria-label={isAr ? "القائمة الرئيسية" : "Primary navigation"}>
          <div className="container" style={{ position: "relative" }}>
            <ul className="primary-nav-list">
              <li>
                <button
                  ref={triggerRef}
                  type="button"
                  className="nav-link"
                  aria-expanded={megaOpen}
                  onClick={() => setMegaOpen((o) => !o)}
                >
                  {isAr ? "المشغولات" : "Jewelry"}
                  <ChevronDown size={14} />
                </button>
              </li>
              <li>
                <Link href={`${base}/bridal/builder`} className={`nav-link ${pathname.includes("/bridal") ? "active" : ""}`}>
                  {isAr ? "كوّني شبكتك" : "Bridal Builder"}
                </Link>
              </li>
              <li>
                <Link href={`${base}/jewelry/bands`} className="nav-link">
                  {isAr ? "الدبل والمحابس" : "Wedding Bands"}
                </Link>
              </li>
              <li>
                <Link href={`${base}/gifts/finder`} className="nav-link">
                  {isAr ? "الهدايا والخدمات" : "Gifts & Services"}
                </Link>
              </li>
              <li>
                <Link href={`${base}/bullion/bars`} className="nav-link">
                  {isAr ? "السبائك والجنيهات" : "Bullion & Coins"}
                </Link>
              </li>
              <li>
                <Link href={`${base}/prices`} className="nav-link">
                  {isAr ? "أسعار الذهب" : "Gold Prices"}
                </Link>
              </li>
              <li>
                <Link href={`${base}/book`} className="nav-link">
                  {isAr ? "احجز زيارة بالسيوف" : "Book Showroom"}
                </Link>
              </li>
              <li>
                <Link href={`${base}/size-guide`} className="nav-link">
                  {isAr ? "دليل المقاسات" : "Size Guide"}
                </Link>
              </li>
              <li>
                <Link href={`${base}/learn`} className="nav-link">
                  {isAr ? "المعرفة والثقة" : "Learn"}
                </Link>
              </li>
            </ul>
          </div>
        </nav>

        {/* Accessible Mega-Menu */}
        {megaOpen && (
          <div className="mega-menu" role="region" aria-label={isAr ? "أقسام المشغولات" : "Jewelry categories"}>
            <div className="container mega-grid">
              <div className="mega-col">
                <h2>{isAr ? "حسب نوع القطعة" : "By Category"}</h2>
                <ul>
                  <li><Link href={`${base}/shop`} onClick={() => setMegaOpen(false)}>{isAr ? "كل المنتجات (120)" : "All Products (120)"}</Link></li>
                  <li><Link href={`${base}/jewelry/rings`} onClick={() => setMegaOpen(false)}>{isAr ? "خواتم وسوليتر" : "Rings & Solitaires"}</Link></li>
                  <li><Link href={`${base}/jewelry/bands`} onClick={() => setMegaOpen(false)}>{isAr ? "دبل ومحابس" : "Wedding Bands"}</Link></li>
                  <li><Link href={`${base}/jewelry/necklaces`} onClick={() => setMegaOpen(false)}>{isAr ? "سلاسل وعقود" : "Necklaces & Chains"}</Link></li>
                  <li><Link href={`${base}/jewelry/bangles`} onClick={() => setMegaOpen(false)}>{isAr ? "غوايش" : "Bangles"}</Link></li>
                  <li><Link href={`${base}/jewelry/bracelets`} onClick={() => setMegaOpen(false)}>{isAr ? "أساور وإنسيالات" : "Bracelets"}</Link></li>
                  <li><Link href={`${base}/jewelry/earrings`} onClick={() => setMegaOpen(false)}>{isAr ? "حلقان" : "Earrings"}</Link></li>
                  <li><Link href={`${base}/jewelry/pendants`} onClick={() => setMegaOpen(false)}>{isAr ? "دلايات" : "Pendants"}</Link></li>
                  <li><Link href={`${base}/jewelry/sets`} onClick={() => setMegaOpen(false)}>{isAr ? "أطقم وشبكات" : "Bridal Sets"}</Link></li>
                  <li><Link href={`${base}/jewelry/anklets`} onClick={() => setMegaOpen(false)}>{isAr ? "خلاخيل" : "Anklets"}</Link></li>
                </ul>
              </div>
              <div className="mega-col">
                <h2>{isAr ? "حسب العيار" : "By Karat"}</h2>
                <ul>
                  <li><Link href={`${base}/shop?karat=24`} onClick={() => setMegaOpen(false)}>{isAr ? "ذهب عيار 24 (سبائك صافية)" : "24K Pure Gold"}</Link></li>
                  <li><Link href={`${base}/shop?karat=21`} onClick={() => setMegaOpen(false)}>{isAr ? "ذهب عيار 21 (المشغولات المصرية)" : "21K Egyptian Gold"}</Link></li>
                  <li><Link href={`${base}/shop?karat=18`} onClick={() => setMegaOpen(false)}>{isAr ? "ذهب عيار 18 (التصميمات العصرية)" : "18K Fine Jewelry"}</Link></li>
                  <li><Link href={`${base}/shop?karat=14`} onClick={() => setMegaOpen(false)}>{isAr ? "ذهب عيار 14" : "14K Gold"}</Link></li>
                </ul>
                <h2 style={{ marginTop: 18 }}>{isAr ? "الاستثمار والادخار" : "Bullion"}</h2>
                <ul>
                  <li><Link href={`${base}/bullion/bars`} onClick={() => setMegaOpen(false)}>{isAr ? "السبائك المغلفة" : "Gold Bars"}</Link></li>
                  <li><Link href={`${base}/bullion/coins`} onClick={() => setMegaOpen(false)}>{isAr ? "الجنيهات وأجزاؤها" : "Gold Coins"}</Link></li>
                  <li><Link href={`${base}/bullion/compare`} onClick={() => setMegaOpen(false)}>{isAr ? "مقارنة تكلفة الجرام" : "Compare Per-Gram"}</Link></li>
                  <li><Link href={`${base}/bullion/planner`} onClick={() => setMegaOpen(false)}>{isAr ? "مخطط ميزانية الادخار" : "Bullion Planner"}</Link></li>
                </ul>
              </div>
              <div className="mega-col">
                <h2>{isAr ? "الخدمات الخاصة" : "Concierge Services"}</h2>
                <ul>
                  <li><Link href={`${base}/bridal/builder`} onClick={() => setMegaOpen(false)}>{isAr ? "كوّني شبكتك حسب ميزانيتك" : "Bridal Suite Builder"}</Link></li>
                  <li><Link href={`${base}/gifts/finder`} onClick={() => setMegaOpen(false)}>{isAr ? "مساعد اختيار الهدية" : "Gift Finder"}</Link></li>
                  <li><Link href={`${base}/custom`} onClick={() => setMegaOpen(false)}>{isAr ? "تصميم خاص حسب الطلب" : "Custom Design"}</Link></li>
                  <li><Link href={`${base}/engraving`} onClick={() => setMegaOpen(false)}>{isAr ? "خدمة النقش بالليزر" : "Engraving Preview"}</Link></li>
                  <li><Link href={`${base}/exchange`} onClick={() => setMegaOpen(false)}>{isAr ? "استبدال الذهب القديم" : "Gold Exchange"}</Link></li>
                  <li><Link href={`${base}/repairs`} onClick={() => setMegaOpen(false)}>{isAr ? "الصيانة وتعديل المقاس" : "Repairs & Resizing"}</Link></li>
                  <li><Link href={`${base}/certificates/verify`} onClick={() => setMegaOpen(false)}>{isAr ? "التحقق من شهادة قطعة" : "Verify Certificate"}</Link></li>
                </ul>
              </div>
              <div className="mega-feature">
                <Image src="/images/cat-sets.jpg" alt={isAr ? "تشكيلة الشبكة الملكية" : "Bridal Suite"}  width={800} height={1000} sizes="(max-width: 768px) 100vw, 50vw" />
                <p className="text-sm" style={{ color: "#DED7C9", marginBottom: 8 }}>
                  {isAr ? "اختاري شبكتك قطعة بقطعة ضمن ميزانيتك" : "Compose your bridal suite piece by piece"}
                </p>
                <Link href={`${base}/bridal/builder`} className="btn btn-primary btn-sm w-full" onClick={() => setMegaOpen(false)}>
                  {isAr ? "ابدئي الآن" : "Start Building"}
                </Link>
              </div>
            </div>
          </div>
        )}
      </header>

      <main id="main-content">{children}</main>

      {/* Footer */}
      <footer className="site-footer">
        <div className="container">
          <div className="footer-grid">
            <div>
              <div className="brand-mark mb-4">
                <BrandEmblem size={40} />
                <span className="brand-text">
                  <span className="brand-name-ar">قصر مجوهرات إيهاب وأخواته</span>
                  <span className="brand-name-en">EHAB GOLD PALACE</span>
                </span>
              </div>
              <p className="text-sm" style={{ maxWidth: 320, color: "#B8B0A2" }}>
                {isAr
                  ? "من فاترينة السيوف إلى يدك. تجربة شراء ذهب مصرية بشفافية الوزن الصافي وسعر الجرام والمصنعية وحجز آمن للقطع والمواعيد."
                  : "From El-Seyouf vitrine to your hand. Transparent net gold weight, direct karat rates, workmanship clarity, and safe showroom reservations."}
              </p>
              <p className="text-xs" style={{ color: "#E2BF78" }}>
                {isAr ? "فرع السيوف — الإسكندرية • يوميًا 11 ص – 10 م (توقيت القاهرة)" : "El-Seyouf Branch — Alexandria • Daily 11 AM – 10 PM (Cairo Time)"}
              </p>
            </div>
            <div className="footer-col">
              <h2>{isAr ? "التسوق والأقسام" : "Shop"}</h2>
              <ul>
                <li><Link href={`${base}/shop`}>{isAr ? "كل المشغولات" : "All Jewelry"}</Link></li>
                <li><Link href={`${base}/bridal/builder`}>{isAr ? "كوّني شبكتك" : "Bridal Builder"}</Link></li>
                <li><Link href={`${base}/bullion/bars`}>{isAr ? "السبائك الذهبية" : "Gold Bars"}</Link></li>
                <li><Link href={`${base}/bullion/coins`}>{isAr ? "الجنيهات الذهبية" : "Gold Coins"}</Link></li>
                <li><Link href={`${base}/compare`}>{isAr ? "المقارنة" : "Compare"}</Link></li>
              </ul>
            </div>
            <div className="footer-col">
              <h2>{isAr ? "الأسعار والخدمات" : "Prices & Services"}</h2>
              <ul>
                <li><Link href={`${base}/prices`}>{isAr ? "مركز أسعار الذهب" : "Gold Price Center"}</Link></li>
                <li><Link href={`${base}/pricing-methodology`}>{isAr ? "منهجية التسعير" : "Pricing Methodology"}</Link></li>
                <li><Link href={`${base}/calculators/gold`}>{isAr ? "حاسبة الذهب" : "Gold Calculator"}</Link></li>
                <li><Link href={`${base}/book`}>{isAr ? "احجز زيارة بالسيوف" : "Book a Visit"}</Link></li>
                <li><Link href={`${base}/track`}>{isAr ? "تتبع طلبك" : "Track Order"}</Link></li>
                <li><Link href={`${base}/certificates/verify`}>{isAr ? "تحقق من شهادة" : "Verify Certificate"}</Link></li>
              </ul>
            </div>
            <div className="footer-col">
              <h2>{isAr ? "السياسات والدعم" : "Policies & Trust"}</h2>
              <ul>
                <li><Link href={`${base}/policies/pricing`}>{isAr ? "صلاحية التسعير" : "Quote Policy"}</Link></li>
                <li><Link href={`${base}/policies/deposits-bookings`}>{isAr ? "الحجز والعربون" : "Deposits & Bookings"}</Link></li>
                <li><Link href={`${base}/policies/returns`}>{isAr ? "الاستبدال والاسترجاع" : "Returns Policy"}</Link></li>
                <li><Link href={`${base}/policies/shipping`}>{isAr ? "التوصيل والتأمين" : "Shipping & Insurance"}</Link></li>
                <li><Link href={`${base}/policies/privacy`}>{isAr ? "الخصوصية" : "Privacy"}</Link></li>
                <li><Link href={`${base}/contact`}>{isAr ? "تواصل معنا" : "Contact"}</Link></li>
              </ul>
            </div>
          </div>

          <div className="footer-bottom">
            <span className="flex items-center gap-2">
              <ShieldCheck size={15} color="#E2BF78" />
              {isAr
                ? "© 2026 قصر مجوهرات إيهاب وأخواته — بيئة عرض تجريبية • لا توجد مدفوعات حقيقية"
                : "© 2026 EHAB GOLD — Demo environment • No live charges"}
            </span>
            <div className="flex items-center gap-4">
              <Link href={switchLangPath}>{isAr ? "English" : "العربية"}</Link>
              <Link href={switchMarketPath}>
                {marketCode === "eg"
                  ? isAr ? "معاينة السعودية (SAR)" : "Preview Saudi (SAR)"
                  : isAr ? "العودة لمصر (EGP)" : "Back to Egypt (EGP)"}
              </Link>
              <Link href="/admin">{isAr ? "الإدارة" : "Admin"}</Link>
            </div>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-bottom-nav" aria-label={isAr ? "تنقل الهاتف" : "Mobile navigation"}>
        <Link href={base} className={`mobile-nav-item ${pathname === base ? "active" : ""}`}>
          <Home size={19} />
          <span>{isAr ? "الرئيسية" : "Home"}</span>
        </Link>
        <Link href={`${base}/shop`} className={`mobile-nav-item ${pathname.includes("/shop") || pathname.includes("/jewelry") ? "active" : ""}`}>
          <LayoutGrid size={19} />
          <span>{isAr ? "الأقسام" : "Shop"}</span>
        </Link>
        <Link href={`${base}/bridal/builder`} className={`mobile-nav-item ${pathname.includes("/bridal") ? "active" : ""}`}>
          <Sparkles size={19} />
          <span>{isAr ? "الشبكة" : "Bridal"}</span>
        </Link>
        <Link href={`${base}/wishlist`} className={`mobile-nav-item ${pathname.includes("/wishlist") ? "active" : ""}`}>
          <Heart size={19} />
          <span>{isAr ? "المفضلة" : "Saved"}</span>
        </Link>
        <Link href={`${base}/account`} className={`mobile-nav-item ${pathname.includes("/account") ? "active" : ""}`}>
          <User size={19} />
          <span>{isAr ? "حسابي" : "Account"}</span>
        </Link>
      </nav>
    </>
  );
}
