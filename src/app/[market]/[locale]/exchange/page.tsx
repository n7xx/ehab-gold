import { ServiceRequestForm } from "@/components/ServiceRequestClient";
import { OldGoldCalculator } from "../calculators/gold/OldGoldCalculator";
import { getFreshRateSnapshot } from "@/services/gold/price-refresh";
import { rateNumbersDisplayable } from "@/lib/gold-rate";
import { getLocale, getMarket } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ExchangePage({ params }: { params: Promise<{ market: string; locale: string }> }) {
  const { market: mCode, locale: lCode } = await params;
  const market = getMarket(mCode);
  const locale = getLocale(lCode);
  const isAr = locale === "ar";
  const rate = await getFreshRateSnapshot();

  return (
    <div className="container section-tight">
      <span className="eyebrow">{isAr ? "الاستبدال" : "Exchange"}</span>
      <h1 className="section-title mb-2">{isAr ? "استبدال الذهب القديم بفحص شفاف" : "Exchange old gold with a transparent inspection"}</h1>
      <p className="text-sm text-secondary mb-6">
        {isAr
          ? "تُفصل قيمة الذهب القديم عن فاتورة القطعة الجديدة تمامًا. القيمة التالية استرشادية حتى الفحص الفعلي بالميزان في فرع السيوف، ومش رصيد ولا خصم من فاتورة."
          : "Old-gold value is kept fully separate from the new piece invoice. The estimate below is indicative until physical inspection and weighing at El-Seyouf; it is not credit or an invoice discount."}
      </p>
      <div className="mb-6">
        {!rateNumbersDisplayable(rate) ? (
          <div className="panel" role="status">
            <p className="text-sm text-secondary">
              {isAr
                ? "سعر السوق المصري الحقيقي غير متاح حاليًا، فتقدير الاستبدال متوقف بدل الحساب بأرقام تجريبية. يمكنك تسجيل طلب فحص بالأسفل."
                : "The real Egyptian market rate is unavailable right now, so the exchange estimate is paused instead of using demo numbers. You can still register an inspection request below."}
            </p>
          </div>
        ) : (
        <OldGoldCalculator
          buyRatesMinor={{ 24: rate.buy_24_minor, 21: rate.buy_21_minor, 18: rate.buy_18_minor, 14: rate.buy_14_minor }}
          locale={locale}
          marketCode={market.code}
        />
        )}
      </div>
      <div className="panel mb-6">
        <h2 style={{ fontSize: "1.15rem", marginBottom: 8 }}>{isAr ? "خطوات الاستبدال" : "How exchange works"}</h2>
        <ol className="text-sm text-secondary" style={{ lineHeight: 2, margin: 0 }}>
          <li>{isAr ? "١. قيّم ذهبك القديم تقديريًا بالحاسبة أعلاه (سعر شراء المحل، وزن صافي، غير ملزم). الملخص بيتنقل تلقائيًا لنموذج الطلب تحت وتقدر تعدّله." : "1. Estimate your old gold above (store buy rate, net weight, non-binding). The summary carries into the request form below and stays editable."}</li>
          <li>{isAr ? "٢. سجّل طلب فحص أو احجز موعد، وخد القطع معاك. طلب التقييم لوحده مش موعد مؤكد." : "2. Register an inspection request or book a visit, and bring the pieces. A valuation request alone is not a confirmed appointment."}</li>
          <li>{isAr ? "٣. الفحص والوزن الفعلي بيأكدوا العيار والوزن الصافي بعد الفصوص." : "3. Inspection and weighing confirm karat and net weight after stones."}</li>
          <li>{isAr ? "٤. قيمة القديم تُسوّى منفصلة تمامًا عن فاتورة القطعة الجديدة، والفرق هو اللي بيتدفع." : "4. Old-gold value settles separately from the new invoice; you pay the difference."}</li>
        </ol>
      </div>
      <ServiceRequestForm
        requestType="exchange"
        locale={locale}
        carryKey="eg-exchange-carry"
        title="طلب فحص واستبدال في السيوف"
        titleEn="Inspection and exchange request at El-Seyouf"
        desc="أدخل العيار والوزن التقديري للقطع المراد فحصها، وراجع ملخص الحاسبة لو ظهر."
        descEn="Enter the estimated karat and weight, and review the calculator summary if it appears."
        extraFields={[
          { key: "karat", label: "العيار التقديري", labelEn: "Estimated karat", kind: "karat" },
          {
            key: "weight", label: "الوزن التقديري بالجرام", labelEn: "Estimated weight (grams)", kind: "weight",
            placeholder: "12.5", placeholderEn: "12.5",
            hint: "الأرقام العربية مقبولة (١٢٫٥). الوزن النهائي بالميزان في الفرع.",
            hintEn: "Arabic numerals are accepted. Final weight is by branch scale.",
          },
          {
            key: "notes", label: "وصف القطع", labelEn: "Piece description", kind: "textarea", maxLength: 800,
            hint: "عدد القطع وأنواعها وأي فصوص ظاهرة. لا تكتب بيانات دفع هنا.",
            hintEn: "How many pieces, their types, and any visible stones. No payment details here.",
          },
        ]}
      />
    </div>
  );
}
