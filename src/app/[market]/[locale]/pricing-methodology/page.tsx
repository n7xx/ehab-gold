import Link from "next/link";
import { getFreshRateSnapshot } from "@/services/gold/price-refresh";
import { rateNumbersDisplayable } from "@/lib/gold-rate";
import { formatMoney, getLocale } from "@/lib/format";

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
        <h2 style={{ fontSize: "1.2rem" }}>{isAr ? "مثال اختبار افتراضي (Section 11)" : "Reference Test Calculation"}</h2>
        <p className="text-sm text-secondary">
          {!rateNumbersDisplayable(rate)
            ? isAr
              ? "سعر السوق المصري الحقيقي غير متاح حاليًا. المثال التالي افتراضي لشرح المعادلة فقط وليس سعر سوق."
              : "The real Egyptian market rate is unavailable. The example below is hypothetical, for the formula only."
            : isAr
              ? `سعر السوق المصري الحالي (عيار 21): ${formatMoney(rate.sell_21_minor, locale)}/جم. المثال التالي افتراضي لشرح المعادلة.`
              : `Current Egyptian market 21K rate: ${formatMoney(rate.sell_21_minor, locale)}/g. The example below is hypothetical.`}
        </p>
        <div className="flex-col gap-2 text-sm">
          <div className="flex justify-between"><span>خاتم 21 (إجمالي 5.20 جم − فصوص 0.20 جم = 5.00 جم خاضع للتسعير × 4,000)</span><bdi className="tabular font-semibold">20,000 ج.م</bdi></div>
          <div className="flex justify-between"><span>مصنعية (200 ج.م × 5 جم)</span><bdi className="tabular">1,000 ج.م</bdi></div>
          <div className="flex justify-between"><span>فصوص</span><bdi className="tabular">600 ج.م</bdi></div>
          <div className="flex justify-between text-emerald"><span>مثال خصم مصنعية 10%</span><bdi className="tabular">−100 ج.م</bdi></div>
          <div className="flex justify-between"><span>توصيل مؤمّن</span><bdi className="tabular">150 ج.م</bdi></div>
          <hr className="divider" />
          <div className="flex justify-between font-bold text-lg"><span>الإجمالي المستحق</span><bdi className="tabular">21,650 ج.م</bdi></div>
          <div className="flex justify-between text-secondary"><span>عربون مُسوّى ومُطبّق</span><bdi className="tabular">−2,000 ج.م</bdi></div>
          <div className="flex justify-between font-bold text-gold"><span>المتبقي</span><bdi className="tabular">19,650 ج.م</bdi></div>
        </div>
        <Link href={`/${market}/${locale}/products/solitaire-classic-sample`} className="btn btn-dark btn-sm mt-4">
          {isAr ? "شاهد مثال التسعير على قطعة" : "See pricing on a piece"}
        </Link>
      </div>
    </div>
  );
}
