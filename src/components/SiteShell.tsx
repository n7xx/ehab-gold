import React from "react";
import Image from "next/image";
import Link from "next/link";
import { AlertTriangle, ShieldCheck } from "lucide-react";
import { BrandEmblem } from "./BrandEmblem";
import { LangDirSync, SearchIsland, HeaderActions, MegaNav, MobileNav } from "./HeaderIslands";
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
  announcement,
  children,
}: {
  marketCode: MarketCode;
  locale: Locale;
  rate: TickerRate;
  announcement?: string;
  children: React.ReactNode;
}) {
  const isAr = locale === "ar";
  const base = `/${marketCode}/${locale}`;
  const market = getMarket(marketCode);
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
      <LangDirSync locale={locale} />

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

      {announcement ? (
        <div className="demo-ribbon" role="note" data-site-announcement="true">
          <span className="demo-ribbon-tag">{announcement}</span>
        </div>
      ) : null}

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

          <SearchIsland base={base} isAr={isAr} />
          <div className="header-actions">
            <HeaderActions base={base} isAr={isAr} marketCode={marketCode} locale={locale} />
          </div>
        </div>

        {/* Primary Desktop Navigation */}
        <nav className="primary-nav" aria-label={isAr ? "القائمة الرئيسية" : "Primary navigation"}>
          <div className="container" style={{ position: "relative" }}>
            <ul className="primary-nav-list">
              <MegaNav isAr={isAr} label={isAr ? "المشغولات" : "Jewelry"}>
                <div className="container mega-grid">
              <div className="mega-col">
                <h2>{isAr ? "حسب نوع القطعة" : "By Category"}</h2>
                <ul>
                  <li><Link href={`${base}/shop`}>{isAr ? "كل المنتجات (120)" : "All Products (120)"}</Link></li>
                  <li><Link href={`${base}/jewelry/rings`}>{isAr ? "خواتم وسوليتر" : "Rings & Solitaires"}</Link></li>
                  <li><Link href={`${base}/jewelry/bands`}>{isAr ? "دبل ومحابس" : "Wedding Bands"}</Link></li>
                  <li><Link href={`${base}/jewelry/necklaces`}>{isAr ? "سلاسل وعقود" : "Necklaces & Chains"}</Link></li>
                  <li><Link href={`${base}/jewelry/bangles`}>{isAr ? "غوايش" : "Bangles"}</Link></li>
                  <li><Link href={`${base}/jewelry/bracelets`}>{isAr ? "أساور وإنسيالات" : "Bracelets"}</Link></li>
                  <li><Link href={`${base}/jewelry/earrings`}>{isAr ? "حلقان" : "Earrings"}</Link></li>
                  <li><Link href={`${base}/jewelry/pendants`}>{isAr ? "دلايات" : "Pendants"}</Link></li>
                  <li><Link href={`${base}/jewelry/sets`}>{isAr ? "أطقم وشبكات" : "Bridal Sets"}</Link></li>
                  <li><Link href={`${base}/jewelry/anklets`}>{isAr ? "خلاخيل" : "Anklets"}</Link></li>
                </ul>
              </div>
              <div className="mega-col">
                <h2>{isAr ? "حسب العيار" : "By Karat"}</h2>
                <ul>
                  <li><Link href={`${base}/shop?karat=24`}>{isAr ? "ذهب عيار 24 (سبائك صافية)" : "24K Pure Gold"}</Link></li>
                  <li><Link href={`${base}/shop?karat=21`}>{isAr ? "ذهب عيار 21 (المشغولات المصرية)" : "21K Egyptian Gold"}</Link></li>
                  <li><Link href={`${base}/shop?karat=18`}>{isAr ? "ذهب عيار 18 (التصميمات العصرية)" : "18K Fine Jewelry"}</Link></li>
                  <li><Link href={`${base}/shop?karat=14`}>{isAr ? "ذهب عيار 14" : "14K Gold"}</Link></li>
                </ul>
                <h2 style={{ marginTop: 18 }}>{isAr ? "الاستثمار والادخار" : "Bullion"}</h2>
                <ul>
                  <li><Link href={`${base}/bullion/bars`}>{isAr ? "السبائك المغلفة" : "Gold Bars"}</Link></li>
                  <li><Link href={`${base}/bullion/coins`}>{isAr ? "الجنيهات وأجزاؤها" : "Gold Coins"}</Link></li>
                  <li><Link href={`${base}/bullion/compare`}>{isAr ? "مقارنة تكلفة الجرام" : "Compare Per-Gram"}</Link></li>
                  <li><Link href={`${base}/bullion/planner`}>{isAr ? "مخطط ميزانية الادخار" : "Bullion Planner"}</Link></li>
                </ul>
              </div>
              <div className="mega-col">
                <h2>{isAr ? "الخدمات الخاصة" : "Concierge Services"}</h2>
                <ul>
                  <li><Link href={`${base}/bridal/builder`}>{isAr ? "كوّني شبكتك حسب ميزانيتك" : "Bridal Suite Builder"}</Link></li>
                  <li><Link href={`${base}/gifts/finder`}>{isAr ? "مساعد اختيار الهدية" : "Gift Finder"}</Link></li>
                  <li><Link href={`${base}/custom`}>{isAr ? "تصميم خاص حسب الطلب" : "Custom Design"}</Link></li>
                  <li><Link href={`${base}/engraving`}>{isAr ? "خدمة النقش بالليزر" : "Engraving Preview"}</Link></li>
                  <li><Link href={`${base}/exchange`}>{isAr ? "استبدال الذهب القديم" : "Gold Exchange"}</Link></li>
                  <li><Link href={`${base}/repairs`}>{isAr ? "الصيانة وتعديل المقاس" : "Repairs & Resizing"}</Link></li>
                  <li><Link href={`${base}/certificates/verify`}>{isAr ? "التحقق من شهادة قطعة" : "Verify Certificate"}</Link></li>
                </ul>
              </div>
              <div className="mega-feature">
                <Image src="/images/cat-sets.jpg" alt={isAr ? "تشكيلة الشبكة الملكية" : "Bridal Suite"}  width={800} height={1000} sizes="(max-width: 768px) 100vw, 50vw" />
                <p className="text-sm" style={{ color: "#DED7C9", marginBottom: 8 }}>
                  {isAr ? "اختاري شبكتك قطعة بقطعة ضمن ميزانيتك" : "Compose your bridal suite piece by piece"}
                </p>
                <Link href={`${base}/bridal/builder`} className="btn btn-primary btn-sm w-full">
                  {isAr ? "ابدئي الآن" : "Start Building"}
                </Link>
              </div>
                </div>
              </MegaNav>
              <li>
                <Link href={`${base}/bridal/builder`} className="nav-link">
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
              <Link href={`/${marketCode}/${isAr ? "en" : "ar"}`}>{isAr ? "English" : "العربية"}</Link>
              <Link href={`/${marketCode === "eg" ? "sa" : "eg"}/${locale}`}>
                {marketCode === "eg"
                  ? isAr ? "معاينة السعودية (SAR)" : "Preview Saudi (SAR)"
                  : isAr ? "العودة لمصر (EGP)" : "Back to Egypt (EGP)"}
              </Link>
              <Link href="/admin">{isAr ? "الإدارة" : "Admin"}</Link>
            </div>
          </div>
        </div>
      </footer>

      <MobileNav base={base} isAr={isAr} />
    </>
  );
}
