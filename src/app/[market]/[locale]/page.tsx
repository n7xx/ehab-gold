import Link from "next/link";
import Image from "next/image";
import { ProductImage } from "@/components/ProductImage";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  MapPin,
  Calculator,
  BookOpen,
  ShieldCheck,
  Scale,
  Gem,
  FileText,
  Sparkles,
  Plus,
} from "lucide-react";
import { getFreshRateSnapshot } from "@/services/gold/price-refresh";
import { getCategoriesWithCounts, getPublicBranches, queryCatalog } from "@/lib/store-service";
import { refreshCatalogTables } from "@/lib/pg-sync";
import { formatGrams, formatMarketTime, formatMoney, getLocale, getMarket, isBranchOpenNow } from "@/lib/format";
import { HomeFeaturedTabs } from "@/components/HomeFeaturedTabs";
import { HomeBudgetForm } from "@/components/HomeBudgetForm";
import { arabicDesignCount, cleanDisplayName } from "@/components/ProductCard";
import { isSandboxRateSource, rateNumbersDisplayable } from "@/lib/gold-rate";

export const dynamic = "force-dynamic";

export default async function HomePage({
  params,
}: {
  params: Promise<{ market: string; locale: string }>;
}) {
  const { market: mCode, locale: lCode } = await params;
  const market = getMarket(mCode);
  const locale = getLocale(lCode);
  const isAr = locale === "ar";
  const base = `/${market.code}/${locale}`;
  const Arrow = isAr ? ArrowLeft : ArrowRight;

  await refreshCatalogTables();
  const rate = await getFreshRateSnapshot();
  const categories = getCategoriesWithCounts();
  const jewelryCats = categories.filter((c) => c.product_count > 0);
  const totalDesigns = categories.reduce((sum, c) => sum + c.product_count, 0);
  const newArrivals = queryCatalog({ market: market.code, availability: "in_stock", limit: 24 }).items;
  const bullionItems = queryCatalog({ market: market.code, category: "bars", limit: 4 }).items.concat(
    queryCatalog({ market: market.code, category: "coins", limit: 2 }).items
  );
  const branch = getPublicBranches()[0];
  const branchOpen = branch ? isBranchOpenNow(branch.open_hour, branch.close_hour, branch.timezone) : true;
  const showRateNumbers = rateNumbersDisplayable(rate);
  const rateUnavailable = isAr ? "غير متاح حاليًا" : "Unavailable";

  const rateCards = [
    { karat: 21, href: "/shop?karat=21", labelAr: "عيار 21 (جرام)", labelEn: "21K Gold (gram)", sell: rate.sell_21_minor, buy: rate.buy_21_minor },
    { karat: 18, href: "/shop?karat=18", labelAr: "عيار 18 (جرام)", labelEn: "18K Gold (gram)", sell: rate.sell_18_minor, buy: rate.buy_18_minor },
    { karat: 24, href: "/bullion/bars", labelAr: "عيار 24 (جرام)", labelEn: "24K Fine (gram)", sell: rate.sell_24_minor, buy: rate.buy_24_minor },
    { karat: 21, href: "/bullion/coins", labelAr: "جنيه الذهب (8 جم)", labelEn: "Gold Sovereign (8g)", sell: rate.pound_sell_minor, buy: rate.pound_buy_minor },
  ];

  const faqs = isAr
    ? [
        {
          q: "هل إضافة القطعة للسلة تثبّت السعر أو تحجزها؟",
          a: "لا. السلة وحدها أداة تجميع استرشادية. عند الانتقال لمراجعة الطلب يصدر الخادم عرض سعر مؤقتًا لمدة 5 دقائق ويحجز الوحدة المادية ذريًا لمنع بيعها لعميل آخر أثناء الدفع.",
        },
        {
          q: "هل أقدر أحجز تجربة في فرع السيوف من غير ما أدفع ثمن القطعة؟",
          a: "نعم. نميّز بوضوح بين «زيارة عامة» (لا تحجز قطعة ولا سعرًا)، و«تجربة قطعة/شبكة» (لتجهيز القطع المتاحة عند موعدك)، و«حجز بعربون» حسب العقد المعتمد.",
        },
        {
          q: "هل المصنعية والفصوص ضمن السعر الظاهر؟",
          a: "نعم. كل سعر في بطاقة المنتج وصفحته يشمل المعدن + المصنعية + الفصوص المعتمدة. يمكنك فتح «تفاصيل السعر» لرؤية كل بند منفصلًا، ولا تُضاف مصنعية مرتين على السبائك شاملة التسعير.",
        },
        {
          q: "أعمل إيه لو المبلغ اتخصم والطلب لسه معلق؟",
          a: "لا تُعد محاولة الدفع مرة ثانية. احتفظ بالرقم المرجعي الظاهر في صفحة الحالة؛ يتحقق الخادم من البنك تلقائيًا، وإذا كانت القطعة قد بيعت بعد انتهاء مهلة الحجز تُحال العملية لمراجعة مالية دون وعد كاذب.",
        },
      ]
    : [
        {
          q: "Does adding an item to the cart lock its price or stock?",
          a: "No. A cart alone is indicative. At checkout review, the server issues a 5-minute quote lock and atomically holds the physical unit to prevent concurrent double-sales.",
        },
        {
          q: "Can I book an in-branch try-on at El-Seyouf without paying full price?",
          a: "Yes. We clearly distinguish General Visits (staff time only), Piece/Bridal Try-Ons, and Deposit Holds with contractual terms.",
        },
        {
          q: "Are workmanship and stones included in the displayed price?",
          a: "Yes. Every catalog price includes metal + workmanship + approved stones. All-inclusive supplier bullion bars never double-charge workmanship.",
        },
        {
          q: "What if I was charged but my order still shows pending?",
          a: "Do not pay again. Keep your reference number; our server verifies settlement with the bank and routes any late-payment conflicts to financial review.",
        },
      ];

  return (
    <>
      {/* 1. HERO SCENE — Section 05 #1 */}
      <section className="hero" aria-label={isAr ? "حملة الشبكة" : "Bridal Campaign"}>
        <Image
          src="/images/hero-bridal.jpg"
          alt={isAr ? "طقم شبكة ذهب عيار 21 على حرير أسود — قصر مجوهرات إيهاب" : "21K gold bridal necklace and earrings on black silk"}
          className="hero-bg"
          fill
          priority
          sizes="100vw"
        />
        <div className="hero-scrim" aria-hidden="true" />
        <div className="container">
          <div className="hero-content">
            <span className="hero-eyebrow">
              {isAr ? "قصر مجوهرات إيهاب وأخواته • فرع السيوف" : "EHAB GOLD PALACE • EL-SEYOUF"}
            </span>
            <h1 className="hero-title">
              {isAr ? "ذهب يليق بحكايتـك" : "Gold Worthy of Your Story"}
            </h1>
            <p className="hero-desc">
              {isAr
                ? "تشكيلة استثنائية من المجوهرات الذهبية صُممت لترافق أجمل لحظات حياتك، بسعر السوق المصري الحي ووضوح كامل في الوزن والمصنعية."
                : "Select your bands, engagement ring, and bridal details to match your taste and budget with complete price and weight transparency."}
            </p>
            <div className="hero-actions">
              <Link href={`${base}/bridal/builder`} className="btn btn-primary btn-lg">
                <Sparkles size={18} />
                {isAr ? "كوّني شبكتك" : "Build Your Shabka"}
              </Link>
              <Link href={`${base}/shop`} className="btn btn-outline-light btn-lg">
                {isAr ? "اكتشفي المجموعة" : "Discover the Collection"}
                <Arrow size={17} />
              </Link>
            </div>
            <div className="hero-proof" aria-label={isAr ? "وضوح الشراء" : "Buying clarity"}>
              <span><Gem size={16} aria-hidden="true" />{isAr ? "عيار ودمغة كل قطعة" : "Karat & hallmark on every piece"}</span>
              <span><Scale size={16} aria-hidden="true" />{isAr ? "وزن صافي ومصنعية مفصّلة" : "Net weight & itemized workmanship"}</span>
              <span><MapPin size={16} aria-hidden="true" />{isAr ? "فرع السيوف — الإسكندرية" : "El-Seyouf branch — Alexandria"}</span>
            </div>
          </div>
        </div>
      </section>

      {/* 3. SHOP BY PIECE — Section 05 #3 */}
      <section className="section section-alt" aria-labelledby="cat-heading">
        <div className="container">
          <div className="section-header">
            <div>
              <span className="eyebrow">{isAr ? "الأقسام" : "Collections"}</span>
              <h2 id="cat-heading" className="section-title">
                {isAr ? "اختاري حسب القطعـة" : "Shop by Piece"}
              </h2>
            </div>
            <Link href={`${base}/shop`} className="btn-link text-sm flex items-center gap-1">
              {isAr ? `تصفح الكتالوج الكامل (${arabicDesignCount(totalDesigns)})` : `Browse full catalog (${totalDesigns} designs)`}
              <Arrow size={15} />
            </Link>
          </div>

          <div className="category-grid category-grid--editorial">
            {jewelryCats.map((cat) => (
              <Link href={`${base}/${cat.group_type === "bullion" ? "bullion" : "jewelry"}/${cat.slug}`} key={cat.slug} className="category-card">
                <div className="category-card-media">
                  <ProductImage src={cat.image_url}
                    alt={isAr ? `صورة توضيحية لفئة ${cat.name_ar}` : `Illustrative photo for ${cat.name_en}`}
                    width={800} height={1000} sizes="(max-width: 768px) 50vw, 25vw" />
                  <span className="badge badge-illustrative product-illustrative">
                    {isAr ? "صورة توضيحية" : "Illustrative photo"}
                  </span>
                </div>
                <div className="category-card-title">
                  <span>{isAr ? cat.name_ar : cat.name_en}</span>
                  <span className="category-card-count tabular">
                    {isAr ? arabicDesignCount(cat.product_count) : `${cat.product_count} designs`}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 4. NEW ARRIVALS — Section 05 #4 */}
      <section className="section" aria-labelledby="new-heading">
        <div className="container">
          <div className="section-header">
            <div>
              <span className="eyebrow">{isAr ? "وصل حديثًا" : "New Arrivals"}</span>
              <h2 id="new-heading" className="section-title">
                {isAr ? "مختارات جاهزة في فرع السيـوف" : "Ready at El-Seyouf Showroom"}
              </h2>
            </div>
            <Link href={`${base}/shop?availability=in_stock`} className="btn-link text-sm">
              {isAr ? "عرض كل المتاح الآن" : "View all in stock"}
            </Link>
          </div>
          <HomeFeaturedTabs allItems={newArrivals} marketCode={market.code} locale={locale} />
        </div>
      </section>

      {/* 5. BRIDAL BUILDER FEATURE — Section 05 #5 */}
      <section className="section section-dark" aria-labelledby="bridal-heading">
        <div className="container editorial-split">
          <div>
            <Image
              src="/images/cat-sets.jpg"
              alt={isAr ? "صورة توضيحية لطقم شبكة كامل" : "Illustrative photo of a complete bridal gold set"}
              className="editorial-split-img tall"
              style={{ maxHeight: 540 }}
             width={800} height={1000} sizes="(max-width: 768px) 50vw, 25vw" />
          </div>
          <div>
            <span className="eyebrow" style={{ color: "var(--champagne)" }}>
              {isAr ? "التجربة الرئيسية" : "Signature Experience"}
            </span>
            <h2 id="bridal-heading" className="section-title" style={{ color: "var(--ivory)", fontSize: "clamp(1.8rem, 3.2vw, 2.6rem)" }}>
              {isAr ? "كوّني شبكتك على ميزانيتك، وشاركيها مع أسرتك بخصوصية" : "Compose Your Bridal Suite Within Budget"}
            </h2>
            <p className="mt-4" style={{ color: "#D5CCC0" }}>
              {isAr
                ? "مثّلي ميزانيتك الفعلية (مثلًا 100,000 ج.م)، ثبّتي الدبل التي أعجبتك، وبدّلي باقي القطع مع رؤية فرق الجنيه والجرامات فورًا قبل حجز جلسة التجربة في السيوف."
                : "Test real budgets (e.g. 100,000 EGP), pin favorite bands, swap pieces with live price & gram delta previews, and share private links hiding prices."}
            </p>
            <div className="steps-list">
              <div className="step-row">
                <span className="step-num" style={{ borderColor: "var(--champagne)", color: "var(--champagne)" }}>1</span>
                <div>
                  <strong style={{ color: "var(--ivory)" }}>{isAr ? "حدّدي الميزانية والأولويات" : "Set budget & essentials"}</strong>
                  <p className="text-sm" style={{ color: "#B8B0A2", margin: 0 }}>
                    {isAr ? "دبلتان، خاتم، سلسلة، حلق، إسورة أو طقم كامل." : "Bands, engagement ring, necklace, earrings, bracelet, or full set."}
                  </p>
                </div>
              </div>
              <div className="step-row">
                <span className="step-num" style={{ borderColor: "var(--champagne)", color: "var(--champagne)" }}>2</span>
                <div>
                  <strong style={{ color: "var(--ivory)" }}>{isAr ? "قارني حتى 3 تشكيلات ذكية" : "Compare 3 optimized proposals"}</strong>
                  <p className="text-sm" style={{ color: "#B8B0A2", margin: 0 }}>
                    {isAr ? "متوازنة، أقل مصنعية، أو أعلى وزن ذهب متاح بالفرع." : "Balanced, lowest workmanship, or highest gold weight."}
                  </p>
                </div>
              </div>
              <div className="step-row">
                <span className="step-num" style={{ borderColor: "var(--champagne)", color: "var(--champagne)" }}>3</span>
                <div>
                  <strong style={{ color: "var(--ivory)" }}>{isAr ? "مشاركة عائلية مع إخفاء السعر" : "Share privately with prices hidden"}</strong>
                  <p className="text-sm" style={{ color: "#B8B0A2", margin: 0 }}>
                    {isAr ? "الرابط يخفي الأسعار والميزانية من الخادم تمامًا ويتيح التصويت." : "Prices and budgets are stripped server-side with revocable links."}
                  </p>
                </div>
              </div>
            </div>
            <div className="flex gap-3 flex-wrap">
              <Link href={`${base}/bridal/builder`} className="btn btn-primary btn-lg">
                <Sparkles size={18} />
                {isAr ? "ابدئي تكوين شبكتك" : "Launch Bridal Builder"}
              </Link>
              <Link href={`${base}/book?service=bridal_tryon`} className="btn btn-outline-light btn-lg">
                {isAr ? "احجزي جلسة تجربة" : "Book Bridal Try-On"}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 2. CLEAR RATES — Section 05 #2 */}
      <section className="section-tight" aria-labelledby="rates-heading">
        <div className="container">
          <div className="section-header" style={{ marginBottom: 20 }}>
            <div>
              <span className="eyebrow">{isAr ? "شفافية التسعير" : "Transparent Rates"}</span>
              <h2 id="rates-heading" className="section-title">
                {isAr ? "أسعار واضحة قبل قرار الشـراء" : "Clear Gold Rates"}
              </h2>
              <p className="text-xs text-muted mt-2" style={{ marginBottom: 0 }}>
                {!showRateNumbers
                  ? isAr
                    ? "سعر السوق المصري غير متاح حاليًا • لا نعرض أرقامًا تجريبية"
                    : "Egyptian market rate unavailable • no placeholder numbers shown"
                  : isSandboxRateSource(rate.source_name)
                    ? isAr ? "سعر اختبار Sandbox" : "Sandbox test rate"
                    : isAr
                      ? `${rate.status === "live" ? "سعر السوق المصري مباشر" : "آخر سعر مصري معروف"} • آخر تحديث: ${formatMarketTime(rate.recorded_at, locale, market.timezone)} (بتوقيت القاهرة)`
                      : `${rate.status === "live" ? "Live Egyptian market rate" : "Last known Egyptian rate"} • Updated: ${formatMarketTime(rate.recorded_at, locale, market.timezone)} Cairo time`}
              </p>
            </div>
            <div className="flex gap-3 flex-wrap">
              <Link href={`${base}/prices`} className="btn btn-outline btn-sm">
                {isAr ? "كل الأسعار والرسوم" : "All Prices & Charts"}
              </Link>
              <Link href={`${base}/pricing-methodology`} className="btn btn-link text-sm">
                {isAr ? "إزاي بنحسبها؟" : "How do we calculate?"}
              </Link>
            </div>
          </div>

          <div className="rate-cards-grid">
            {rateCards.map((rc) => (
              <Link href={`${base}${rc.href}`} key={rc.labelEn} className="rate-card">
                <span className="rate-card-label">{isAr ? rc.labelAr : rc.labelEn}</span>
                <span className="rate-card-price tabular">
                  <bdi>{showRateNumbers ? formatMoney(rc.sell, locale, market.currency) : rateUnavailable}</bdi>
                </span>
                <div className="rate-card-meta">
                  <span>{isAr ? "لو بتشتري من المحل" : "Store sells"}</span>
                  <span className="tabular">
                    {isAr ? "شراء منا:" : "Buys:"}{" "}
                    <bdi>{showRateNumbers ? formatMoney(rc.buy, locale, market.currency) : rateUnavailable}</bdi>
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 6. SHOP BY BUDGET — Section 05 #6 */}
      <section className="section" aria-labelledby="budget-heading">
        <div className="container">
          <div className="panel-ivory" style={{ padding: "clamp(24px, 4vw, 44px)" }}>
            <span className="eyebrow">{isAr ? "تسوق حسب الميزانية" : "Shop by Budget"}</span>
            <h2 id="budget-heading" className="section-title mb-2">
              {isAr ? "كل النتائج تشمل المصنعية والفصوص — بدون تجاوز سقفك" : "All Results Include Workmanship — Strictly Within Cap"}
            </h2>
            <p className="text-secondary text-sm mb-6">
              {isAr
                ? "أدخلي الحد الأدنى والأعلى بالجنيه المصري لعرض القطع المتوفرة فعليًا ضمن ميزانيتك."
                : "Enter your budget range to explore pieces priced accurately with workmanship included."}
            </p>
            <HomeBudgetForm marketCode={market.code} locale={locale} />
          </div>
        </div>
      </section>

      {/* 7. BULLION & COINS TABLE — Section 05 #8 */}
      <section className="section section-alt" aria-labelledby="bullion-heading">
        <div className="container">
          <div className="section-header">
            <div>
              <span className="eyebrow">{isAr ? "الاستثمار والادخار" : "Investment Bullion"}</span>
              <h2 id="bullion-heading" className="section-title">
                {isAr ? "السبائك والجنيهات — مقارنة تكلفة الجرام الشاملة" : "Gold Bars & Sovereign Coins"}
              </h2>
            </div>
            <div className="flex gap-3 flex-wrap">
              <Link href={`${base}/bullion/compare`} className="btn btn-dark btn-sm">
                <Calculator size={15} />
                {isAr ? "حاسبة المقارنة" : "Compare Calculator"}
              </Link>
              <Link href={`${base}/bullion/planner`} className="btn btn-outline btn-sm">
                {isAr ? "مخطط الادخار" : "Budget Planner"}
              </Link>
            </div>
          </div>

          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{isAr ? "المنتج" : "Item"}</th>
                  <th>{isAr ? "العيار" : "Karat"}</th>
                  <th>{isAr ? "الوزن" : "Weight"}</th>
                  <th>{isAr ? "السعر النهائي" : "Final Price"}</th>
                  <th>{isAr ? "سعر الجرام شامل" : "All-in / Gram"}</th>
                  <th>{isAr ? "التسعير" : "Structure"}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {bullionItems.map((b) => (
                  <tr key={b.id}>
                    <td className="font-semibold">{cleanDisplayName(isAr ? b.nameAr : b.nameEn)}</td>
                    <td><bdi>{b.karat}K</bdi></td>
                    <td className="tabular"><bdi>{formatGrams(b.billableMicroGrams, locale)}</bdi></td>
                    <td className="tabular font-bold"><bdi>{formatMoney(b.priceMinor, locale, b.currency)}</bdi></td>
                    <td className="tabular text-secondary"><bdi>{formatMoney(b.effectivePerGramMinor, locale, b.currency)}</bdi></td>
                    <td>
                      <span className={`badge ${b.supplierAllInclusive ? "badge-emerald" : "badge-neutral"}`}>
                        {b.supplierAllInclusive
                          ? isAr ? "شامل (بلا تكرار مصنعية)" : "All-in"
                          : isAr ? "معدن + مصنعية" : "Itemized"}
                      </span>
                    </td>
                    <td>
                      <Link href={`${base}/products/${b.slug}`} className="btn btn-outline btn-sm">
                        {isAr ? "تفاصيل" : "View"}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* 8. GIFTS & SERVICES QUICK GRID — Section 05 #9 */}
      <section className="section" aria-labelledby="gifts-heading">
        <div className="container">
          <div className="section-header">
            <div>
              <span className="eyebrow">{isAr ? "خدمات تميز المعرض" : "Palace Services"}</span>
              <h2 id="gifts-heading" className="section-title">
                {isAr ? "هدايا وخدمات مصممة حولـك" : "Gifts & Concierge Services"}
              </h2>
            </div>
          </div>
          {[
            {
              gAr: "شبكة وهدية", gEn: "Bridal & gifts",
              items: [
                { href: "/bridal/builder", tAr: "كوّني شبكتك", tEn: "Bridal Builder", dAr: "تشكيلات ضمن ميزانيتك مع مشاركة عائلية بإخفاء السعر.", dEn: "Suites within budget, shareable with prices hidden." },
                { href: "/gifts/finder", tAr: "مساعد اختيار الهدية", tEn: "Gift Finder", dAr: "اقتراحات تناسب المناسبة والميزانية، مع توضيح إن كان المقاس مطلوبًا.", dEn: "Ideas by occasion and budget, with honest sizing needs." },
                { href: "/engraving", tAr: "النقش بالليزر ومعاينته", tEn: "Engraving Preview", dAr: "جرب النص العربي أو الإنجليزي على المساحة الفعلية للدبلة.", dEn: "Preview Arabic/English text before ordering." },
              ],
            },
            {
              gAr: "سبائك وأسعار وتقييم", gEn: "Bullion, prices & valuation",
              items: [
                { href: "/bullion/bars", tAr: "السبائك والجنيهات", tEn: "Bars & Coins", dAr: "مقارنة تكلفة الجرام الشاملة قبل الشراء.", dEn: "Compare all-in per-gram cost before buying." },
                { href: "/prices", tAr: "أسعار الذهب اليوم", tEn: "Gold Prices", dAr: "سعر البيع والشراء ووقت آخر تحديث.", dEn: "Sell and buy rates with update time." },
                { href: "/exchange", tAr: "استبدال وتقييم الذهب القديم", tEn: "Gold Exchange & Valuation", dAr: "حساب نطاق أولي ثم فحص مستقل بالفرع.", dEn: "Indicative estimate plus formal branch appraisal." },
              ],
            },
            {
              gAr: "زيارة ودعم", gEn: "Visit & support",
              items: [
                { href: "/book", tAr: "احجز زيارة بالسيوف", tEn: "Book a Visit", dAr: "تجربة قطعة أو جلسة شبكة أو قياس مقاس.", dEn: "Try a piece, a bridal session, or sizing." },
                { href: "/size-guide", tAr: "دليل المقاسات", tEn: "Size Guide", dAr: "قياس الخاتم والدبلة والغويشة والسلسلة قبل الطلب.", dEn: "Measure rings, bands, bangles and chains first." },
                { href: "/repairs", tAr: "الصيانة وتعديل المقاس", tEn: "Repairs & Resizing", dAr: "رقم متابعة وتوثيق الوزن قبل وبعد الخدمة.", dEn: "Tracked weight-verified workshop care." },
                { href: "/certificates/verify", tAr: "التحقق من شهادة قطعة", tEn: "Verify Certificate", dAr: "طابق رمز الشهادة مع القطعة والعيار والوزن.", dEn: "Match a certificate code to piece, karat and weight." },
              ],
            },
          ].map((group) => (
            <div key={group.gEn} className="mb-6">
              <h3 className="text-base font-semibold mb-3">{isAr ? group.gAr : group.gEn}</h3>
              <div className="rate-cards-grid">
                {group.items.map((s) => (
                  <Link href={`${base}${s.href}`} key={s.href} className="service-card"
                    aria-label={isAr ? `افتح خدمة: ${s.tAr}` : `Open service: ${s.tEn}`}>
                    <span className="service-card-title">{isAr ? s.tAr : s.tEn}</span>
                    <p className="service-card-desc">{isAr ? s.dAr : s.dEn}</p>
                    <span className="btn-link text-sm" aria-hidden="true">
                      {isAr ? `افتح ${s.tAr} ←` : `Open ${s.tEn} →`}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 9. VISIT EL-SEYOUF — Section 05 #10 */}
      <section className="section section-alt" aria-labelledby="branch-heading">
        <div className="container editorial-split">
          <div>
            <span className="eyebrow">{isAr ? "المعرض الرئيسي" : "Flagship Showroom"}</span>
            <h2 id="branch-heading" className="section-title">
              {isAr ? "زورينا في فرع السيوف بالإسكندريـة" : "Visit Our El-Seyouf Showroom"}
            </h2>
            <p className="mt-4 text-secondary">
              {isAr ? branch?.address_ar : branch?.address_en}
            </p>
            <div className="flex items-center gap-3 mb-6 flex-wrap">
              <span className={`badge ${branchOpen ? "badge-emerald" : "badge-amber"}`}>
                {branchOpen ? (isAr ? "مفتوح الآن • 11 ص – 10 م" : "Open Now • 11 AM – 10 PM") : (isAr ? "مغلق حاليًا • يفتح 11 ص" : "Closed • Opens 11 AM")}
              </span>
              <span className="text-xs text-muted">{isAr ? "بتوقيت القاهرة، والعطلات قد تختلف فأكد قبل الزيارة" : "Cairo time; holidays may differ, confirm before visiting"}</span>
            </div>
            <div className="flex gap-3 flex-wrap">
              <Link href={`${base}/book`} className="btn btn-dark btn-lg">
                <Calendar size={17} />
                {isAr ? "احجز زيارة أو تجربة" : "Book a Visit"}
              </Link>
              <Link href={`${base}/branches/seyouf`} className="btn btn-outline btn-lg">
                <MapPin size={17} />
                {isAr ? "تفاصيل الفرع والاتجاهات" : "Branch Details"}
              </Link>
            </div>
          </div>
          <div>
            <Image
              src="/images/branch-seyouf.svg"
              alt={isAr ? "تصور واجهة فرع السيوف — قصر مجوهرات إيهاب" : "El-Seyouf showroom concept"}
              className="editorial-split-img"
             width={800} height={1000} sizes="(max-width: 768px) 50vw, 25vw"  unoptimized />
          </div>
        </div>
      </section>

      {/* 10. TRUST & KNOWLEDGE — Section 05 #11 */}
      <section className="section" aria-labelledby="trust-heading">
        <div className="container">
          <div className="section-header">
            <div>
              <span className="eyebrow">{isAr ? "الثقة والمعرفة" : "Trust & Knowledge"}</span>
              <h2 id="trust-heading" className="section-title">
                {isAr ? "افهم كل تفصيلة قبل ما تدفـع" : "Understand Every Detail Before Paying"}
              </h2>
            </div>
          </div>

          <div className="split-layout">
            {/* Sample Transparent Invoice */}
            <div className="panel">
              <div className="flex items-center justify-between mb-4">
                <h3 className="flex items-center gap-2" style={{ margin: 0, fontSize: "1.2rem" }}>
                  <FileText size={18} color="#79531D" />
                  {isAr ? "نموذج فاتورة توضيحي (مثال عرض)" : "Sample Transparent Invoice"}
                </h3>
                <span className="badge badge-gold">{isAr ? "بلا بيانات شخصية" : "No PII"}</span>
              </div>
              <div className="flex-col gap-2 text-sm">
                <div className="flex justify-between"><span>{isAr ? "خاتم عيار 21 (إجمالي 5.20 جم − فصوص 0.20 جم)" : "21K Ring (5.20g gross − 0.20g stone)"}</span><bdi className="tabular font-semibold">5.00 جم</bdi></div>
                <div className="flex justify-between"><span>{isAr ? `قيمة المعدن (5 جم × ${showRateNumbers ? formatMoney(rate.sell_21_minor, locale) : rateUnavailable})` : `Metal (5g × ${showRateNumbers ? formatMoney(rate.sell_21_minor, locale) : rateUnavailable})`}</span><bdi className="tabular">{showRateNumbers ? formatMoney(rate.sell_21_minor * 5, locale) : rateUnavailable}</bdi></div>
                <div className="flex justify-between"><span>{isAr ? "المصنعية (5 جم × 200 ج.م)" : "Workmanship (5g × 200 EGP)"}</span><bdi className="tabular">1,000 ج.م</bdi></div>
                <div className="flex justify-between"><span>{isAr ? "الفصوص المعتمدة" : "Stones"}</span><bdi className="tabular">600 ج.م</bdi></div>
                <div className="flex justify-between text-emerald"><span>{isAr ? "مثال خصم مصنعية 10% عند وجود عرض معتمد" : "Example 10% workmanship discount when an approved offer applies"}</span><bdi className="tabular">−100 ج.م</bdi></div>
                <div className="flex justify-between"><span>{isAr ? "توصيل مؤمّن" : "Insured delivery"}</span><bdi className="tabular">150 ج.م</bdi></div>
                <hr className="divider" />
                <div className="flex justify-between font-bold text-lg"><span>{isAr ? "الإجمالي" : "Total Payable"}</span><bdi className="tabular">{showRateNumbers ? formatMoney(rate.sell_21_minor * 5 + 165000, locale) : rateUnavailable}</bdi></div>
                <div className="flex justify-between text-secondary"><span>{isAr ? "عربون مُسوّى ومُطبّق" : "Applied deposit"}</span><bdi className="tabular">−2,000 ج.م</bdi></div>
                <div className="flex justify-between font-bold text-gold"><span>{isAr ? "المتبقي المستحق" : "Remaining Due"}</span><bdi className="tabular">{showRateNumbers ? formatMoney(rate.sell_21_minor * 5 - 35000, locale) : rateUnavailable}</bdi></div>
              </div>
              <Link href={`${base}/products/solitaire-classic-sample`} className="btn btn-outline btn-sm mt-4 w-full">
                {isAr ? "جرّبي هذا المثال داخل صفحة القطعة" : "Try this exact example on PDP"}
              </Link>
            </div>

            {/* Guides */}
            <div className="flex-col gap-3">
              {[
                { href: "/learn/karat-18-vs-21-vs-24", ar: "الفرق بين عيار 24 و21 و18", en: "24K vs 21K vs 18K Explained" },
                { href: "/size-guide", ar: "دليل معرفة مقاس الخاتم والغويشة (معايرة 100%)", en: "Calibrated Ring & Bangle Size Guide" },
                { href: "/certificates/verify", ar: "التحقق من شهادة قطعة برمزها الفريد", en: "Verify a Piece Certificate" },
                { href: "/learn/bars-vs-coins", ar: "السبيكة أم الجنيه الذهب للادخار؟", en: "Gold Bars vs Sovereign Coins" },
              ].map((g) => (
                <Link href={`${base}${g.href}`} key={g.href} className="panel flex items-center justify-between gap-4" style={{ padding: "18px 20px" }}>
                  <span className="flex items-center gap-3 font-semibold">
                    {g.href.includes("verify") ? <ShieldCheck size={19} color="#17634C" /> : <BookOpen size={19} color="#79531D" />}
                    {isAr ? g.ar : g.en}
                  </span>
                  <Arrow size={17} color="#786D60" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 11. FAQ — Section 05 #12 */}
      <section className="section section-alt" aria-labelledby="faq-heading">
        <div className="container" style={{ maxWidth: 920 }}>
          <div className="section-header" style={{ justifyContent: "center", textAlign: "center" }}>
            <div>
              <span className="eyebrow">{isAr ? "الأسئلة المتكررة" : "FAQ"}</span>
              <h2 id="faq-heading" className="section-title">
                {isAr ? "إجابات صريحة من سياساتنا الفعليـة" : "Straight Answers From Our Policies"}
              </h2>
            </div>
          </div>
          <div className="faq-list">
            {faqs.map((f, idx) => (
              <details key={idx} className="faq-item">
                <summary>
                  <span>{f.q}</span>
                  <Plus size={18} color="#79531D" />
                </summary>
                <div className="faq-answer">{f.a}</div>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
