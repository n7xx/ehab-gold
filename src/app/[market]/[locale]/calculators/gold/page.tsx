import { getFreshRateSnapshot } from "@/services/gold/price-refresh";
import { rateNumbersDisplayable } from "@/lib/gold-rate";
import { getLocale } from "@/lib/format";
import { GoldCalculatorClient } from "@/components/GoldCalculatorClient";

export const dynamic = "force-dynamic";

export default async function GoldCalculatorPage({
  params,
}: {
  params: Promise<{ market: string; locale: string }>;
}) {
  const { locale: lCode } = await params;
  const locale = getLocale(lCode);
  const isAr = locale === "ar";
  const rate = await getFreshRateSnapshot();

  return (
    <div className="container section-tight">
      <span className="eyebrow">{isAr ? "حاسبات الذهب" : "Gold Calculators"}</span>
      <h1 className="section-title mb-2">{isAr ? "حاسبة الذهب وإعادة البيع التقديرية" : "Gold & Resale Calculator"}</h1>
      <p className="text-sm text-secondary mb-6">
        {isAr ? "حسابات استرشادية فورية مبنية على آخر سعر سوق متاح. تقبل الأرقام العربية والإنجليزية (مثل ٢٫٥ أو 2.5)." : "Indicative estimates based on the latest available market rate."}
      </p>
      {!rateNumbersDisplayable(rate) ? (
        <div className="panel">
          <p className="text-sm text-secondary">
            {isAr
              ? "سعر السوق المصري الحقيقي غير متاح حاليًا، فالحاسبة متوقفة بدل الحساب بأرقام تجريبية."
              : "The real Egyptian market rate is unavailable, so the calculator is paused instead of using placeholder numbers."}
          </p>
        </div>
      ) : (
      <GoldCalculatorClient
        rates={{
          24: { sell: rate.sell_24_minor, buy: rate.buy_24_minor },
          21: { sell: rate.sell_21_minor, buy: rate.buy_21_minor },
          18: { sell: rate.sell_18_minor, buy: rate.buy_18_minor },
          14: { sell: rate.sell_14_minor, buy: rate.buy_14_minor },
        }}
        locale={locale}
      />
      )}
    </div>
  );
}
