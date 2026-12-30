import Link from "next/link";
import { TrendingUp, AlertCircle, Calculator, Bell } from "lucide-react";
import { getFreshRateSnapshot } from "@/services/gold/price-refresh";
import { getGoldPriceSourceMeta, getRateHistory, queryCatalog } from "@/lib/store-service";
import {
  GOLD_MARKET_HOURS_AR,
  GOLD_MARKET_HOURS_EN,
  isSandboxRateSource,
  rateFreshness,
  rateNumbersDisplayable,
  rateProvidesOunce,
} from "@/lib/gold-rate";
import { formatMarketTime, formatMoney, getLocale, getMarket } from "@/lib/format";
import { PriceAlertForm } from "@/components/PriceAlertForm";
import { PriceDiscovery } from "./PriceDiscovery";

export const dynamic = "force-dynamic";

export default async function PricesPage({
  params,
}: {
  params: Promise<{ market: string; locale: string }>;
}) {
  const { market: mCode, locale: lCode } = await params;
  const market = getMarket(mCode);
  const locale = getLocale(lCode);
  const isAr = locale === "ar";
  const base = `/${market.code}/${locale}`;

  const rate = await getFreshRateSnapshot();
  const meta = getGoldPriceSourceMeta();
  const history = getRateHistory(24);
  const bars = queryCatalog({ category: "bars", limit: 3 }).items;
  const discoveryItems = queryCatalog({ availability: "in_stock", limit: 120 }).items;
  const showNumbers = rateNumbersDisplayable(rate);
  const freshness = rateFreshness(rate);
  const checkedAt = meta?.checkedAt ?? rate.recorded_at;
  const priceChangedAt = meta?.priceChangedAt ?? null;

  // Build crisp SVG sparkline polyline from actual DB history (never fabricate missing points)
  const vals = history.map((h) => h.sell_21_minor);
  const minV = vals.length ? Math.min(...vals) : 0;
  const maxV = vals.length ? Math.max(...vals) : 0;
  const range = Math.max(1, maxV - minV);
  const svgW = 680;
  const svgH = 180;
  const pad = 20;
  const points = history
    .map((h, i) => {
      const x = pad + (i / Math.max(1, history.length - 1)) * (svgW - pad * 2);
      const y = svgH - pad - ((h.sell_21_minor - minV) / range) * (svgH - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const first = history[0];
  const changeMinor = first && history.length > 1 ? rate.sell_21_minor - first.sell_21_minor : 0;

  const rows = [
    { labelAr: "عيار 24 (جرام — 999.9)", labelEn: "24K Fine Gold (g)", sell: rate.sell_24_minor, buy: rate.buy_24_minor, karat: 24 },
    { labelAr: "عيار 21 (جرام — 875)", labelEn: "21K Gold (g)", sell: rate.sell_21_minor, buy: rate.buy_21_minor, karat: 21 },
    { labelAr: "عيار 18 (جرام — 750)", labelEn: "18K Gold (g)", sell: rate.sell_18_minor, buy: rate.buy_18_minor, karat: 18 },
    { labelAr: "عيار 14 (جرام — 585)", labelEn: "14K Gold (g)", sell: rate.sell_14_minor, buy: rate.buy_14_minor, karat: 14 },
    { labelAr: "جنيه الذهب (8 جم — عيار 21)", labelEn: "Gold Sovereign (8g 21K)", sell: rate.pound_sell_minor, buy: rate.pound_buy_minor, karat: 21, href: "/bullion/coins", ctaAr: "الجنيهات وأسعارها النهائية", ctaEn: "Coins & final prices" },
  ];

  return (
    <div className="container section-tight">
      <div className="section-header">
        <div>
          <span className="eyebrow">{isAr ? "مركز أسعار الذهب" : "Gold Price Center"}</span>
          <h1 className="section-title">{isAr ? "أسعار الذهب اليوم — للمعدن فقط قبل المصنعية" : "Gold Rates — Metal Only Before Workmanship"}</h1>
          <p className="text-sm text-secondary mt-2">
            {isAr ? "المصدر: " : "Source: "}
            {rate.source_name === "gramaty" ? (
              <a href="https://gramaty.app/prices" target="_blank" rel="noopener noreferrer">
                {isAr ? "جراماتي (gramaty.app)" : "Gramaty (gramaty.app)"}
              </a>
            ) : rate.source_name === "manual-admin" ? (
              isAr ? "سعر معتمد من إدارة قصر إيهاب" : "Approved Ehab Gold manual rate"
            ) : isSandboxRateSource(rate.source_name) ? (
              isAr ? "بيانات اختبار Sandbox" : "Sandbox test fixture"
            ) : (
              isAr ? "غير متاح حاليًا" : "Currently unavailable"
            )}
            {showNumbers
              ? isAr
                ? ` • آخر فحص: ${formatMarketTime(checkedAt, locale, market.timezone)} بتوقيت القاهرة`
                : ` • Last checked: ${formatMarketTime(checkedAt, locale, market.timezone)} Cairo time`
              : isAr
                ? " • لا يوجد سعر سوق حقيقي حديث لعرضه الآن"
                : " • No recent real market rate to display right now"}
            {showNumbers && priceChangedAt
              ? isAr
                ? ` • آخر تغير للسعر: ${formatMarketTime(priceChangedAt, locale, market.timezone)}`
                : ` • Price last changed: ${formatMarketTime(priceChangedAt, locale, market.timezone)}`
              : ""}
            {isAr ? ` • ساعات السوق: ${GOLD_MARKET_HOURS_AR}` : ` • Market hours: ${GOLD_MARKET_HOURS_EN}`}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`badge ${freshness === "paused" || freshness === "demo" ? "badge-burgundy" : "badge-gold"}`}>
            {freshness === "sandbox"
              ? isAr ? "سعر اختبار Sandbox" : "Sandbox test rate"
              : freshness === "demo"
                ? isAr ? "السعر غير متاح" : "Rate unavailable"
                : freshness === "paused"
                  ? isAr ? "متوقف مؤقتًا • آخر سعر معروف" : "Paused • Last known"
                  : freshness === "stale"
                    ? isAr ? "آخر سعر معروف • خارج ساعات التحديث أو جار التحديث" : "Last known • Outside update hours or refreshing"
                    : isAr ? "سعر السوق المصري مباشر" : "Live Egyptian market"}
          </span>
          {rateProvidesOunce(rate.source_name) ? (
            <span className="badge badge-neutral">
              {isAr ? "الأونصة العالمية:" : "Global Oz:"} <bdi className="tabular">${(rate.ounce_usd_cents / 100).toFixed(0)}</bdi>
            </span>
          ) : null}
        </div>
      </div>

      {(rate.status === "paused" || !showNumbers) && (
        <div className="callout callout-error mb-6">
          <AlertCircle size={18} />
          <span>
            {!showNumbers
              ? isAr
                ? "لا يوجد سعر سوق مصري حقيقي حديث متاح الآن، فلا نعرض أرقامًا تجريبية. عروض الشراء متوقفة حتى يصل سعر حقيقي حديث."
                : "No recent real Egyptian market rate is available, so no placeholder numbers are shown. Checkout quotes stay paused until a real rate arrives."
              : isAr
                ? "تم إيقاف التسعير مؤقتًا من الإدارة. المعروض آخر سعر معروف، ويُمنع إصدار عروض شراء جديدة حتى استئناف التحديث."
                : "Pricing is temporarily paused. Last known rates shown; new checkout quotes are paused."}
          </span>
        </div>
      )}

      {/* Main Buy/Sell Table */}
      <div className="data-table-wrap mb-6">
        <table className="data-table">
          <caption className="text-xs text-muted" style={{ textAlign: "start", padding: 8 }}>{isAr ? "أسعار المعدن فقط: عمود الشراء من المحل وعمود البيع للمحل منفصلان، والمصنعية لا تدخل هنا." : "Metal-only rates: store-sell and store-buy columns are separate; workmanship is not included here."}</caption>
          <thead>
            <tr>
              <th>{isAr ? "العيار / الوحدة" : "Karat / Unit"}</th>
              <th>{isAr ? "السعر لو هتشتري من المحل (معدن فقط)" : "Store Sells to You (Metal only)"}</th>
              <th>{isAr ? "السعر لو هتبيع للمحل" : "Store Buys From You"}</th>
              <th>{isAr ? "تصفح" : "Explore"}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.labelEn}>
                <td className="font-semibold">{isAr ? r.labelAr : r.labelEn}</td>
                <td className="tabular font-bold" style={{ fontSize: "1.12rem" }}>
                  <bdi>{showNumbers ? formatMoney(r.sell, locale, market.currency) : isAr ? "غير متاح" : "Unavailable"}</bdi>
                </td>
                <td className="tabular text-secondary">
                  <bdi>{showNumbers ? formatMoney(r.buy, locale, market.currency) : isAr ? "غير متاح" : "Unavailable"}</bdi>
                </td>
                <td>
                  <Link href={`${base}${"href" in r && r.href ? r.href : `/shop?karat=${r.karat}`}`} className="btn btn-outline btn-sm">
                    {isAr ? ("ctaAr" in r && r.ctaAr ? r.ctaAr : `قطع عيار ${r.karat}`) : ("ctaEn" in r && r.ctaEn ? r.ctaEn : `Shop ${r.karat}K`)}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Historical Chart + Accessible Data Table */}
      <div className="split-layout mb-6">
        <div className="panel">
          <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
            <div>
              <h2 style={{ fontSize: "1.2rem", margin: 0 }}>{isAr ? "مسار سعر عيار 21 الحقيقي" : "21K Real Rate Trend"}</h2>
              <span className="text-xs text-muted">{isAr ? "لا نملأ فجوات البيانات بأسعار مختلقة" : "No fabricated gap interpolation"}</span>
            </div>
            {history.length > 1 && first ? (
              <span className="badge badge-emerald tabular">
                <TrendingUp size={13} />
                {changeMinor >= 0 ? "+" : ""}{formatMoney(changeMinor, locale, market.currency)}
                {first.sell_21_minor > 0 ? ` (${changeMinor >= 0 ? "+" : ""}${((changeMinor / first.sell_21_minor) * 100).toFixed(2)}%)` : ""}
                {" "}{isAr ? `منذ ${formatMarketTime(first.recorded_at, locale, market.timezone)}` : `since ${formatMarketTime(first.recorded_at, locale, market.timezone)}`}
              </span>
            ) : null}
          </div>
          {history.length === 0 ? (
            <p className="text-sm text-secondary">
              {isAr
                ? "لا يوجد تاريخ أسعار حقيقي مسجل بعد. سيظهر المسار هنا بعد أول تحديثات حقيقية من المصدر."
                : "No real price history recorded yet. The trend will appear after the first real source updates."}
            </p>
          ) : history.length === 1 ? (
            <p className="text-sm text-secondary">
              {isAr
                ? `نقطة حقيقية واحدة مسجلة حتى الآن: عيار 21 بسعر ${formatMoney(history[0].sell_21_minor, locale, market.currency)} في ${formatMarketTime(history[0].recorded_at, locale, market.timezone)}.`
                : `One real point recorded so far: 21K at ${formatMoney(history[0].sell_21_minor, locale, market.currency)} on ${formatMarketTime(history[0].recorded_at, locale, market.timezone)}.`}
            </p>
          ) : (
          <>
          <svg viewBox={`0 0 ${svgW} ${svgH}`} style={{ width: "100%", height: "auto", background: "var(--ivory)", borderRadius: 4, border: "1px solid var(--border)" }} role="img" aria-label="21K gold trend chart">
            <polyline fill="none" stroke="#79531D" strokeWidth="2.5" points={points} />
            {history.map((h, i) => {
              const x = pad + (i / Math.max(1, history.length - 1)) * (svgW - pad * 2);
              const y = svgH - pad - ((h.sell_21_minor - minV) / range) * (svgH - pad * 2);
              return <circle key={h.id} cx={x} cy={y} r={i === history.length - 1 ? 5 : 2.5} fill={i === history.length - 1 ? "#17634C" : "#E2BF78"} />;
            })}
          </svg>
          <details className="mt-3 text-sm">
            <summary style={{ cursor: "pointer", fontWeight: 600 }}>
              {isAr ? "عرض جدول البيانات البديل (إتاحة الوصول)" : "Show accessible data table"}
            </summary>
            <div className="data-table-wrap mt-2">
              <table className="data-table">
                <thead>
                  <tr><th>{isAr ? "الوقت" : "Time"}</th><th>{isAr ? "عيار 21 بيع" : "21K Sell"}</th></tr>
                </thead>
                <tbody>
                  {history.slice(-8).reverse().map((h) => (
                    <tr key={h.id}>
                      <td className="text-xs">{formatMarketTime(h.recorded_at, locale, market.timezone)}</td>
                      <td className="tabular font-semibold">{formatMoney(h.sell_21_minor, locale, market.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          </>
          )}
        </div>

        {/* Why is ring price different from gram rate? */}
        <div className="flex-col gap-4">
          <div className="panel-ivory">
            <h3 style={{ fontSize: "1.15rem", marginBottom: 8 }}>
              {isAr ? "ليه سعر الخاتم مختلف عن سعر الجرام؟" : "Why is a ring priced above the raw gram rate?"}
            </h3>
            <p className="text-sm text-secondary mb-3">
              {isAr
                ? "سعر الشاشة يمثل قيمة الذهب الخام فقط. أما القطعة النهائية فتشمل: وزن الذهب الصافي (بعد خصم الفصوص) + المصنعية + قيمة الفصوص + أي رسوم تغليف أو توصيل."
                : "Board rates reflect raw metal only. Final piece price adds workmanship, stones, and optional delivery or gift wrap."}
            </p>
            <div className="flex gap-2 flex-wrap">
              <Link href={`${base}/pricing-methodology`} className="btn btn-dark btn-sm">{isAr ? "منهجية التسعير بالأرقام" : "Pricing Methodology"}</Link>
              <Link href={`${base}/calculators/gold`} className="btn btn-outline btn-sm">
                <Calculator size={14} /> {isAr ? "حاسبة الذهب" : "Gold Calculator"}
              </Link>
            </div>
          </div>

          <div className="panel">
            <h3 className="flex items-center gap-2" style={{ fontSize: "1.1rem", marginBottom: 10 }}>
              <Bell size={16} color="#79531D" />
              {isAr ? "تنبيه سعر غير ملزم" : "Non-Binding Price Alert"}
            </h3>
            <PriceAlertForm locale={locale} current21Egp={Math.round(rate.sell_21_minor / 100)} />
          </div>
        </div>
      </div>


      {showNumbers && <PriceDiscovery items={discoveryItems} marketCode={market.code} locale={locale} />}

      {/* EG-074: global gap stays hidden without a licensed, time-synced ounce + FX source */}
      <div className="panel-ivory mb-6">
        <h2 style={{ fontSize: "1.1rem", marginBottom: 6 }}>{isAr ? "الفجوة مع السعر العالمي" : "Gap vs global price"}</h2>
        <p className="text-sm text-secondary" style={{ margin: 0 }}>
          {isAr
            ? "لا نعرض رقم فجوة عالمية حاليًا، لأن حسابها الصحيح يحتاج سعر أونصة وسعر صرف مرخصين ومتزامنين زمنيًا وبنفس اتجاه المعاملة، وهو غير متوفر لدينا الآن. أي رقم بدون ذلك هيبقى مضلل، فبنخفيه بدل ما نخترعه. الفرق بين سعر شراء المحل وبيعه ظاهر في الجدول أعلاه وهو شيء مختلف عن الفجوة العالمية."
            : "We do not show a global-gap figure right now: a correct one needs licensed, time-synced ounce and FX rates in the same transaction direction, which we do not currently have. Rather than invent a number, we hide it. The store buy/sell spread in the table above is a different thing."}
        </p>
      </div>

      {/* EG-079: only evidence-backed trust items; no unverified insurance/return badges */}
      <div className="panel mb-6">
        <h2 style={{ fontSize: "1.1rem", marginBottom: 8 }}>{isAr ? "ثقة تقدر تتحقق منها بنفسك" : "Trust you can verify yourself"}</h2>
        <div className="flex gap-2 flex-wrap">
          <Link href={`${base}/pricing-methodology`} className="btn btn-outline btn-sm">{isAr ? "فاتورة مفصلة: منهجية التسعير" : "Itemized invoice: pricing methodology"}</Link>
          <Link href={`${base}/certificates/verify`} className="btn btn-outline btn-sm">{isAr ? "تحقق من شهادة قطعة" : "Verify a piece certificate"}</Link>
          <Link href={`${base}/track`} className="btn btn-outline btn-sm">{isAr ? "تتبع طلبك" : "Track your order"}</Link>
          <Link href={`${base}/contact`} className="btn btn-outline btn-sm">{isAr ? "تواصل مع الفرع" : "Contact the branch"}</Link>
        </div>
        <p className="text-xs text-muted mt-3" style={{ marginBottom: 0 }}>
          {isAr ? "لا نعرض شارات تأمين أو استرجاع قبل اعتماد وثائقها رسميًا من إدارة الفرع." : "We do not display insurance or returns badges before their documents are officially approved by branch management."}
        </p>
      </div>

      {/* Buy bullion CTA */}
      {bars.length > 0 && (
        <div className="panel">
          <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
            <h3 style={{ margin: 0 }}>{isAr ? "اشترِ سبيكة محددة بسعرها الشامل" : "Featured Bullion Bars"}</h3>
            <Link href={`${base}/bullion/planner`} className="btn btn-outline btn-sm">
              {isAr ? "مخطط ميزانية الادخار" : "Bullion Planner"}
            </Link>
          </div>
          <div className="flex gap-3 flex-wrap">
            {bars.map((b) => (
              <Link href={`${base}/products/${b.slug}`} key={b.id} className="btn btn-outline btn-sm">
                {isAr ? b.nameAr : b.nameEn} — <bdi className="tabular font-bold">{formatMoney(b.priceMinor, locale, b.currency)}</bdi>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
