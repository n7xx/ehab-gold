import { ServiceRequestForm } from "@/components/ServiceRequestClient";
import { GoldCalculatorClient } from "@/components/GoldCalculatorClient";
import { getActiveRateSnapshot } from "@/lib/store-service";
import { getLocale } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ExchangePage({ params }: { params: Promise<{ market: string; locale: string }> }) {
  const { locale: lCode } = await params;
  const locale = getLocale(lCode);
  const rate = getActiveRateSnapshot();

  return (
    <div className="container section-tight">
      <span className="eyebrow">الاستبدال</span>
      <h1 className="section-title mb-2">استبدال الذهب القديم بفحص شفاف</h1>
      <p className="text-sm text-secondary mb-6">
        تُفصل قيمة الذهب القديم عن فاتورة القطعة الجديدة تمامًا. القيمة التالية استرشادية حتى الفحص الفعلي بالميزان في فرع السيوف.
      </p>
      <div className="mb-6">
        <GoldCalculatorClient
          rates={{
            24: { sell: rate.sell_24_minor, buy: rate.buy_24_minor },
            21: { sell: rate.sell_21_minor, buy: rate.buy_21_minor },
            18: { sell: rate.sell_18_minor, buy: rate.buy_18_minor },
            14: { sell: rate.sell_14_minor, buy: rate.buy_14_minor },
          }}
          locale={locale}
        />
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
