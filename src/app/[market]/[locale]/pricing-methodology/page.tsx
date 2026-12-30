import Link from "next/link";
import { getFreshRateSnapshot } from "@/services/gold/price-refresh";
import { rateNumbersDisplayable } from "@/lib/gold-rate";
import { formatMarketTime, formatMoney, getLocale } from "@/lib/format";
import { calculatePricingExample, PRICING_EXAMPLE } from "@/lib/pricing";
import { rateFreshness, rateStatusLabel } from "@/lib/gold-rate";

export const dynamic = "force-dynamic";

export default async function PricingMethodologyPage({
  params,
}: {
  params: Promise<{ market: string; locale: string }>;
}) {
  const { market, locale: lCode } = await params;
  const locale = getLocale(lCode);
  const isAr = locale === "ar";
  const rate = await getFreshRateSnapshot();
  const showRate = rateNumbersDisplayable(rate);
  // EG-003: one shared example definition. When a real snapshot exists the
  // example is computed from that same snapshot (matching the home invoice
  // sample); the 4,000 EGP/g fixture is shown only as a labelled teaching
  // hypothetical, never as the current market rate.
  const exampleRateMinor = showRate ? rate.sell_21_minor : PRICING_EXAMPLE.hypotheticalRatePerGramMinor;
  const example = calculatePricingExample(exampleRateMinor);
  const hypothetical = calculatePricingExample(PRICING_EXAMPLE.hypotheticalRatePerGramMinor);
  const line = example.lines[0];

  return (
    <div className="container section-tight" style={{ maxWidth: 920 }}>
      <span className="eyebrow">{isAr ? "منهجية التسعير" : "Pricing Methodology"}</span>
      <h1 className="section-title mb-4">
        {isAr ? "كيف نحسب سعر كل قطعة بدقة القروش؟" : "How We Calculate Every Piece to the Piaster"}
      </h1>
      <div className="panel mb-6">
        <h2 style={{ fontSize: "1.25rem" }}>{isAr ? "المعادلة المعتمدة على الخادم" : "Server-Side Authoritative Formula"}</h2>
        <pre
          dir="ltr"
          style={{
            background: "var(--charcoal)",
            color: "var(--champagne)",
            padding: 18,
            borderRadius: 4,
            overflowX: "auto",
            fontSize: "0.86rem",
            lineHeight: 1.7,
          }}
        >
{`metal         = billable_alloy_grams × retail_rate_for_selected_karat
workmanship   = approved_rule(per_gram | per_unit | percent | included)
items         = metal + workmanship + stones + approved_extras
discount      = min(eligible_workmanship_base, approved_coupon)
payable       = items - discount + non_included_fees + tax + delivery
remaining_due = payable - settled_deposits_applied`}
        </pre>
        <ul className="text-sm text-secondary" style={{ lineHeight: 1.9 }}>
          <li>{isAr ? "لا نستخدم الأعداد العائمة (float) في الفواتير؛ كل المبالغ تُخزن وتُحسب بوحدات القروش الصحيحة." : "Zero floating-point math in invoices; all amounts use exact integer minor units."}</li>
          <li>{isAr ? "سعر عيار 21 المنشور يُستخدم مباشرة ولا يُضرب مجددًا في 21/24." : "Published 21K rates are applied directly—never multiplied by 21/24 again."}</li>
          <li>{isAr ? "السبيكة شاملة التسعير من المورد لا تُضاف عليها مصنعية ثانية." : "All-inclusive supplier bullion bars never incur duplicate workmanship."}</li>
          <li>{isAr ? "كوبونات الخصم على المصنعية لا تمس قيمة المعدن أو الفصوص أبدًا." : "Workmanship coupon, if availables strictly never discount raw metal or stones."}</li>
        </ul>
      </div>

      <div className="panel-ivory">
        <h2 style={{ fontSize: "1.2rem" }}>{isAr ? "مثال محسوب بنفس معادلة الخادم" : "Example Using the Server Formula"}</h2>
        <p className="text-sm text-secondary">
          {showRate
            ? isAr
              ? `${rateStatusLabel(rateFreshness(rate), locale)} (عيار 21): ${formatMoney(rate.sell_21_minor, locale)}/جم • ${formatMarketTime(rate.recorded_at, locale)} بتوقيت القاهرة. المثال التالي محسوب من نفس لقطة السعر دي.`
              : `${rateStatusLabel(rateFreshness(rate), locale)} (21K): ${formatMoney(rate.sell_21_minor, locale)}/g • ${formatMarketTime(rate.recorded_at, locale)} Cairo time. The example below uses that same snapshot.`
            : isAr
              ? "سعر السوق المصري الحقيقي غير متاح حاليًا. المثال التالي افتراضي تعليمي بسعر 4,000 ج.م/جم لشرح المعادلة فقط وليس سعر سوق."
              : "The real Egyptian market rate is unavailable. The example below is a teaching hypothetical at 4,000 EGP/g, not a market rate."}
        </p>
        <div className="flex-col gap-2 text-sm">
          <div className="flex justify-between"><span>{isAr ? `خاتم 21 (إجمالي 5.20 جم − فصوص 0.20 جم = 5.00 جم خاضع للتسعير × ${formatMoney(exampleRateMinor, locale)})` : `21K ring (5.20g gross − 0.20g stones = 5.00g billable × ${formatMoney(exampleRateMinor, locale)})`}</span><bdi className="tabular font-semibold">{formatMoney(line.metalMinor, locale)}</bdi></div>
          <div className="flex justify-between"><span>{isAr ? "مصنعية (200 ج.م × 5 جم)" : "Workmanship (200 EGP × 5g)"}</span><bdi className="tabular">{formatMoney(line.workmanshipMinor, locale)}</bdi></div>
          <div className="flex justify-between"><span>{isAr ? "فصوص" : "Stones"}</span><bdi className="tabular">{formatMoney(line.stonesMinor, locale)}</bdi></div>
          <div className="flex justify-between text-emerald"><span>{isAr ? "مثال خصم مصنعية 10%" : "Example 10% workmanship discount"}</span><bdi className="tabular">−{formatMoney(example.discountTotalMinor, locale)}</bdi></div>
          <div className="flex justify-between"><span>{isAr ? "توصيل مؤمّن" : "Insured delivery"}</span><bdi className="tabular">{formatMoney(example.deliveryMinor, locale)}</bdi></div>
          <hr className="divider" />
          <div className="flex justify-between font-bold text-lg"><span>{isAr ? "الإجمالي المستحق" : "Total payable"}</span><bdi className="tabular">{formatMoney(example.payableMinor, locale)}</bdi></div>
          {showRate && (
            <p className="text-xs text-muted">
              {isAr
                ? `للمقارنة التعليمية فقط: نفس المثال بسعر افتراضي 4,000 ج.م/جم = ${formatMoney(hypothetical.payableMinor, locale)}، وهو ليس سعر السوق الحالي.`
                : `Teaching comparison only: the same example at a hypothetical 4,000 EGP/g = ${formatMoney(hypothetical.payableMinor, locale)}, not the current market rate.`}
            </p>
          )}
        </div>
        <Link href={`/${market}/${locale}/products/solitaire-classic-sample`} className="btn btn-dark btn-sm mt-4">
          {isAr ? "شاهد مثال التسعير على قطعة" : "See pricing on a piece"}
        </Link>
      </div>
    </div>
  );
}
