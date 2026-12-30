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
  const rate = await getFreshRateSnapshot();

  return (
    <div className="container section-tight">
      <span className="eyebrow">الاستبدال</span>
      <h1 className="section-title mb-2">استبدال الذهب القديم بفحص شفاف</h1>
      <p className="text-sm text-secondary mb-6">
        تُفصل قيمة الذهب القديم عن فاتورة القطعة الجديدة تمامًا. القيمة التالية استرشادية حتى الفحص الفعلي بالميزان في فرع السيوف.
      </p>
      <div className="mb-6">
        {!rateNumbersDisplayable(rate) ? (
          <div className="panel">
            <p className="text-sm text-secondary">
              سعر السوق المصري الحقيقي غير متاح حاليًا، فتقدير الاستبدال متوقف بدل الحساب بأرقام تجريبية. يمكنك حجز موعد الفحص بالأسفل.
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
        <h2 style={{ fontSize: "1.15rem", marginBottom: 8 }}>خطوات الاستبدال</h2>
        <ol className="text-sm text-secondary" style={{ lineHeight: 2, margin: 0 }}>
          <li>١. قيّم ذهبك القديم تقديريًا بالحاسبة أعلاه (سعر شراء المحل، وزن صافي، غير ملزم).</li>
          <li>٢. احجز موعد فحص في السيوف وخد القطع معاك.</li>
          <li>٣. الفحص والوزن الفعلي بيأكدوا العيار والوزن الصافي بعد الفصوص.</li>
          <li>٤. قيمة القديم تُسوّى منفصلة تمامًا عن فاتورة القطعة الجديدة، والفرق هو اللي بيتدفع.</li>
        </ol>
      </div>
      <ServiceRequestForm
        requestType="exchange"
        title="احجز موعد فحص واستبدال في السيوف"
        desc="أدخل العيار والوزن التقديري للقطع المراد فحصها."
        extraFields={[
          { key: "karat", label: "العيار التقديري", placeholder: "21 / 18" },
          { key: "weight", label: "الوزن التقديري بالجرام", placeholder: "12.5" },
        ]}
      />
    </div>
  );
}
