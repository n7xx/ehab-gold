import React from "react";
import Image from "next/image";
import Link from "next/link";
import { AlertTriangle, ShieldCheck } from "lucide-react";
import { BrandEmblem } from "./BrandEmblem";
import { LangDirSync, OfflineBanner, SearchIsland, HeaderActions, MegaNav, MobileNav } from "./HeaderIslands";
import { formatMarketTime, formatMoney, getMarket, type Locale, type MarketCode } from "@/lib/format";
import { isSandboxRateSource, rateNumbersDisplayable } from "@/lib/gold-rate";

interface TickerRate {
  sell_24_minor: number;
  sell_21_minor: number;
  sell_18_minor: number;
  pound_sell_minor: number;
  status: string;
  source_name?: string;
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
  const showRateNumbers = rateNumbersDisplayable({
    source_name: rate.source_name ?? "",
    status: rate.status as "live" | "stale" | "paused" | "demo",
    recorded_at: rate.recorded_at,
  });
  const isSandboxRate = isSandboxRateSource(rate.source_name);
  const unavailable = isAr ? "غير متاح حاليًا" : "Unavailable";

  return (
    <>
      <a href="#main-content" className="skip-link">
        {isAr ? "انتقل إلى المحتوى الرئيسي" : "Skip to main content"}
      </a>
      <LangDirSync locale={locale} />
      <OfflineBanner isAr={isAr} />

      <div className="demo-ribbon" role="note">
        <span className="demo-ribbon-tag">
          <AlertTriangle size={13} aria-hidden="true" />
          {isAr
            ? "نسخة عرض تجريبية — لا يتم تحصيل مدفوعات حقيقية"
            : "Demonstration preview — no real payments are collected"}
        </span>
        <div className="demo-ribbon-links">
          <Link href={`${base}/pricing-methodology`}>{isAr ? "كيف نحسب السعر؟" : "How pricing works"}</Link>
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
          <div className="ticker-items" aria-label={isAr ? "أسعار الذهب في مصر" : "Egyptian gold rates"}>
            <span className="ticker-item">
              <span className={`ticker-status-dot ${rate.status === "live" ? "live" : "stale"}`} />
              <strong className="ticker-status-label">
                {isSandboxRate
                  ? isAr ? "سعر اختبار Sandbox" : "Sandbox test rate"
                  : !showRateNumbers
                    ? isAr ? "سعر السوق غير متاح حاليًا" : "Market rate unavailable"
                    : rate.status === "paused"
                      ? isAr ? "تسعير متوقف مؤقتًا • آخر سعر معروف" : "Rates Paused • Last known"
                      : rate.status === "live"
                        ? isAr ? "سعر السوق المصري • البيع للمستهلك" : "Egyptian market • Retail Sell"
                        : isAr ? "آخر سعر معروف • جار التحديث" : "Last known • Refreshing"}
              </strong>
            </span>
            <span className="ticker-item">
              <span className="ticker-karat">21K</span>
              <bdi className="tabular">{showRateNumbers ? formatMoney(rate.sell_21_minor, locale, market.currency) : unavailable}</bdi>
            </span>
            <span className="ticker-item">
              <span className="ticker-karat">18K</span>
              <bdi className="tabular">{showRateNumbers ? formatMoney(rate.sell_18_minor, locale, market.currency) : unavailable}</bdi>
            </span>
            <span className="ticker-item">
              <span className="ticker-karat">{isAr ? "الجنيه" : "Coin"}</span>
              <bdi className="tabular">{showRateNumbers ? formatMoney(rate.pound_sell_minor, locale, market.currency) : unavailable}</bdi>
            </span>
          </div>
          <div className="ticker-meta">
            <span className="desktop-only text-xs">
              {isAr ? "آخر تحديث:" : "Updated:"}{" "}
              <bdi suppressHydrationWarning>
                {formatMarketTime(rate.recorded_at, locale, market.timezone, false)}
              </bdi>
            </span>
            <Link href={`${base}/prices`} className="ticker-link"
              aria-label={isAr ? "كل أسعار الذهب في مصر اليوم" : "All Egyptian gold prices today"}>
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
                  <li><Link href={`${base}/shop`}>{isAr ? "كل المنتجات" : "All Products"}</Link></li>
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
                <Image src="/images/cat-sets.jpg" alt={isAr ? "صورة توضيحية لتشكيلة شبكة" : "Illustrative photo of a bridal suite"}  width={800} height={1000} sizes="(max-width: 768px) 100vw, 50vw" />
                <p className="text-sm" style={{ color: "#DED7C9", marginBottom: 8 }}>
                  {isAr ? "صورة توضيحية — اختاري شبكتك قطعة بقطعة ضمن ميزانيتك" : "Illustrative photo — compose your bridal suite piece by piece"}
                </p>
                <Link href={`${base}/bridal/builder`} className="btn btn-primary btn-sm w-full">
                  {isAr ? "ابدئي الآن" : "Start Building"}
                </Link>
              </div>
                </div>
              </MegaNav>
              <MegaNav isAr={isAr} label={isAr ? "خدمات حسب احتياجك" : "Services"} menuId="services-mega-menu"
                menuLabel={isAr ? "الخدمات حسب النية" : "Services by intent"}>
                <div className="container mega-grid">
                  <div className="mega-col">
                    <h2>{isAr ? "شبكة وهدية" : "Bridal & Gifts"}</h2>
                    <ul>
                      <li><Link href={`${base}/bridal/builder`}>{isAr ? "كوّني شبكتك حسب ميزانيتك" : "Bridal Suite Builder"}</Link></li>
                      <li><Link href={`${base}/gifts/finder`}>{isAr ? "مساعد اختيار الهدية" : "Gift Finder"}</Link></li>
                      <li><Link href={`${base}/jewelry/bands`}>{isAr ? "الدبل والمحابس" : "Wedding Bands"}</Link></li>
                      <li><Link href={`${base}/engraving`}>{isAr ? "النقش بالليزر ومعاينته" : "Engraving Preview"}</Link></li>
                    </ul>
                  </div>
                  <div className="mega-col">
                    <h2>{isAr ? "سبائك وأسعار وتقييم" : "Bullion, Prices & Valuation"}</h2>
                    <ul>
                      <li><Link href={`${base}/bullion/bars`}>{isAr ? "السبائك والجنيهات" : "Bars & Coins"}</Link></li>
                      <li><Link href={`${base}/prices`}>{isAr ? "أسعار الذهب اليوم" : "Gold Prices"}</Link></li>
                      <li><Link href={`${base}/calculators/gold`}>{isAr ? "حاسبة الذهب" : "Gold Calculator"}</Link></li>
                      <li><Link href={`${base}/exchange`}>{isAr ? "استبدال وتقييم الذهب القديم" : "Exchange & Valuation"}</Link></li>
                      <li><Link href={`${base}/pricing-methodology`}>{isAr ? "منهجية التسعير" : "Pricing Methodology"}</Link></li>
                    </ul>
                  </div>
                  <div className="mega-col">
                    <h2>{isAr ? "زيارة ودعم" : "Visit & Support"}</h2>
                    <ul>
                      <li><Link href={`${base}/book`}>{isAr ? "احجز زيارة بالسيوف" : "Book a Visit"}</Link></li>
                      <li><Link href={`${base}/size-guide`}>{isAr ? "دليل المقاسات" : "Size Guide"}</Link></li>
                      <li><Link href={`${base}/certificates/verify`}>{isAr ? "التحقق من شهادة قطعة" : "Verify Certificate"}</Link></li>
                      <li><Link href={`${base}/repairs`}>{isAr ? "الصيانة وتعديل المقاس" : "Repairs & Resizing"}</Link></li>
                      <li><Link href={`${base}/custom`}>{isAr ? "تصميم خاص حسب الطلب" : "Custom Design"}</Link></li>
                      <li><Link href={`${base}/track`}>{isAr ? "تتبع طلبك" : "Track Order"}</Link></li>
                      <li><Link href={`${base}/learn`}>{isAr ? "أدلة شراء الذهب" : "Buying Guides"}</Link></li>
                      <li><Link href={`${base}/contact`}>{isAr ? "تواصل معنا" : "Contact"}</Link></li>
                    </ul>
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
                  {isAr ? "هدية" : "Gifts"}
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
            </ul>
          </div>
        </nav>
      </header>

      <main id="main-content">{children}</main>

      {/* Footer */}
      <footer className="site-footer">
        <div className="container">
          <div className="footer-grid">
            <div className="footer-brand">
              <div className="brand-mark footer-brand-mark">
                <BrandEmblem size={40} />
                <span className="brand-text">
                  <span className="brand-name-ar">قصر مجوهرات إيهاب وأخواته</span>
                  <span className="brand-name-en">EHAB GOLD PALACE</span>
                </span>
              </div>
              <p className="footer-brand-text">
                {isAr
                  ? "من فاترينة السيوف إلى يدك. تجربة شراء ذهب مصرية بشفافية الوزن الصافي وسعر الجرام والمصنعية وحجز آمن للقطع والمواعيد."
                  : "From El-Seyouf vitrine to your hand. Transparent net gold weight, direct karat rates, workmanship clarity, and safe showroom reservations."}
              </p>
              <p className="footer-branch">
                {isAr ? "فرع السيوف — الإسكندرية • يوميًا 11 ص – 10 م (توقيت القاهرة)" : "El-Seyouf Branch — Alexandria • Daily 11 AM – 10 PM (Cairo Time)"}
              </p>
            </div>
            <div className="footer-col">
              <h2>{isAr ? "تسوق وشبكة وهدية" : "Shop, Bridal & Gifts"}</h2>
              <ul>
                <li><Link href={`${base}/shop`}>{isAr ? "كل المشغولات" : "All Jewelry"}</Link></li>
                <li><Link href={`${base}/bridal/builder`}>{isAr ? "كوّني شبكتك" : "Bridal Builder"}</Link></li>
                <li><Link href={`${base}/gifts/finder`}>{isAr ? "مساعد اختيار الهدية" : "Gift Finder"}</Link></li>
                <li><Link href={`${base}/jewelry/bands`}>{isAr ? "الدبل والمحابس" : "Wedding Bands"}</Link></li>
                <li><Link href={`${base}/engraving`}>{isAr ? "معاينة النقش" : "Engraving Preview"}</Link></li>
                <li><Link href={`${base}/wishlist`}>{isAr ? "المفضلة" : "Wishlist"}</Link></li>
                <li><Link href={`${base}/compare`}>{isAr ? "المقارنة" : "Compare"}</Link></li>
              </ul>
            </div>
            <div className="footer-col">
              <h2>{isAr ? "سبائك وأسعار وتقييم" : "Bullion, Prices & Valuation"}</h2>
              <ul>
                <li><Link href={`${base}/bullion/bars`}>{isAr ? "السبائك الذهبية" : "Gold Bars"}</Link></li>
                <li><Link href={`${base}/bullion/coins`}>{isAr ? "الجنيهات الذهبية" : "Gold Coins"}</Link></li>
                <li><Link href={`${base}/prices`}>{isAr ? "مركز أسعار الذهب" : "Gold Price Center"}</Link></li>
                <li><Link href={`${base}/pricing-methodology`}>{isAr ? "منهجية التسعير" : "Pricing Methodology"}</Link></li>
                <li><Link href={`${base}/calculators/gold`}>{isAr ? "حاسبة الذهب" : "Gold Calculator"}</Link></li>
                <li><Link href={`${base}/exchange`}>{isAr ? "استبدال وتقييم الذهب القديم" : "Exchange & Valuation"}</Link></li>
              </ul>
            </div>
            <div className="footer-col">
              <h2>{isAr ? "زيارة ودعم وسياسات" : "Visit, Support & Policies"}</h2>
              <ul>
                <li><Link href={`${base}/book`}>{isAr ? "احجز زيارة بالسيوف" : "Book a Visit"}</Link></li>
                <li><Link href={`${base}/size-guide`}>{isAr ? "دليل المقاسات" : "Size Guide"}</Link></li>
                <li><Link href={`${base}/certificates/verify`}>{isAr ? "تحقق من شهادة" : "Verify Certificate"}</Link></li>
                <li><Link href={`${base}/repairs`}>{isAr ? "الصيانة وتعديل المقاس" : "Repairs & Resizing"}</Link></li>
                <li><Link href={`${base}/custom`}>{isAr ? "تصميم خاص حسب الطلب" : "Custom Design"}</Link></li>
                <li><Link href={`${base}/track`}>{isAr ? "تتبع طلبك" : "Track Order"}</Link></li>
                <li><Link href={`${base}/learn`}>{isAr ? "أدلة شراء الذهب" : "Gold Buying Guides"}</Link></li>
                <li><Link href={`${base}/account`}>{isAr ? "حسابي وطلباتي" : "My Account & Orders"}</Link></li>
                <li><Link href={`${base}/contact`}>{isAr ? "تواصل معنا" : "Contact"}</Link></li>
                <li><Link href={`${base}/policies/pricing`}>{isAr ? "صلاحية التسعير" : "Quote Policy"}</Link></li>
                <li><Link href={`${base}/policies/deposits-bookings`}>{isAr ? "الحجز والعربون" : "Deposits & Bookings"}</Link></li>
                <li><Link href={`${base}/policies/returns`}>{isAr ? "الاستبدال والاسترجاع" : "Returns Policy"}</Link></li>
                <li><Link href={`${base}/policies/shipping`}>{isAr ? "التوصيل والتأمين" : "Shipping & Insurance"}</Link></li>
                <li><Link href={`${base}/policies/privacy`}>{isAr ? "الخصوصية" : "Privacy"}</Link></li>
              </ul>
            </div>
          </div>

          <div className="footer-bottom">
            <span className="footer-copy">
              <ShieldCheck size={15} color="#E2BF78" />
              {isAr
                ? "© 2026 قصر مجوهرات إيهاب وأخواته — نسخة عرض تجريبية — لا يتم تحصيل مدفوعات حقيقية"
                : "© 2026 EHAB GOLD — Demonstration preview — no real payments are collected"}
            </span>
            <div className="flex items-center gap-4">
              <Link className="footer-lang" href={`/${marketCode}/${isAr ? "en" : "ar"}`}>{isAr ? "English" : "العربية"}</Link>
            </div>
          </div>
        </div>
      </footer>

      <MobileNav base={base} isAr={isAr} />
    </>
  );
}
