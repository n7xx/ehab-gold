import { getFreshRateSnapshot } from "@/services/gold/price-refresh";
import { rateFreshness, rateNumbersDisplayable } from "@/lib/gold-rate";
import { formatMarketTime, getLocale, getMarket } from "@/lib/format";
import { OldGoldCalculator } from "./OldGoldCalculator";
import { GoldCalculatorClient } from "@/components/GoldCalculatorClient";

export const dynamic = "force-dynamic";

export default async function GoldCalculatorPage({
  params,
}: {
  params: Promise<{ market: string; locale: string }>;
}) {
  const { market: mCode, locale: lCode } = await params;
  const market = getMarket(mCode);
  const locale = getLocale(lCode);
  const isAr = locale === "ar";
  const rate = await getFreshRateSnapshot();

  return (
    <div className="container section-tight">
      <span className="eyebrow">{isAr ? "حاسبات الذهب" : "Gold Calculators"}</span>
      <h1 className="section-title mb-2">{isAr ? "دهبي يساوي كام؟ وحاسبة تكلفة القطعة" : "What Is My Gold Worth? + Piece Cost"}</h1>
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
      <>
      <OldGoldCalculator
        buyRatesMinor={{ 24: rate.buy_24_minor, 21: rate.buy_21_minor, 18: rate.buy_18_minor, 14: rate.buy_14_minor }}
        locale={locale}
        marketCode={market.code}
        rateNote={isAr ? `السعر المستخدم بتوقيت القاهرة: ${formatMarketTime(rate.recorded_at, locale, market.timezone)}.` : `Rate timestamp (Cairo): ${formatMarketTime(rate.recorded_at, locale, market.timezone)}.`}
      />
      <GoldCalculatorClient
        rates={{
          24: { sell: rate.sell_24_minor, buy: rate.buy_24_minor },
          21: { sell: rate.sell_21_minor, buy: rate.buy_21_minor },
          18: { sell: rate.sell_18_minor, buy: rate.buy_18_minor },
          14: { sell: rate.sell_14_minor, buy: rate.buy_14_minor },
        }}
        locale={locale}
        rateStatus={rateFreshness(rate)}
        rateTimestamp={rate.recorded_at}
      />
      </>
      )}
    </div>
  );
}
