import { queryCatalog } from "@/lib/store-service";
import { refreshCatalogTables } from "@/lib/pg-sync";
import { getLocale, getMarket } from "@/lib/format";
import { BullionPlannerClient } from "@/components/BullionPlannerClient";

export const dynamic = "force-dynamic";

export default async function BullionPlannerPage({
  params,
}: {
  params: Promise<{ market: string; locale: string }>;
}) {
  const { market: mCode, locale: lCode } = await params;
  const market = getMarket(mCode);
  const locale = getLocale(lCode);
  const isAr = locale === "ar";
  await refreshCatalogTables();
  const bars = queryCatalog({ category: "bars", availability: "in_stock", limit: 20 }).items;
  const coins = queryCatalog({ category: "coins", availability: "in_stock", limit: 20 }).items;

  return (
    <div className="container section-tight">
      <span className="eyebrow">{isAr ? "مخطط الادخار" : "Bullion Planner"}</span>
      <h1 className="section-title mb-2">{isAr ? "قسّم ميزانيتك بين السبائك والجنيهات المتاحة" : "Split Your Budget Across Available Bullion"}</h1>
      <p className="text-sm text-secondary mb-6">
        {isAr ? "التخطيط يلتزم بالمخزون والتكاليف الفعلية ولا يقدم توقعات سعر أو وعود ربح." : "No price forecasts or return guarantees—pure stock-aware planning."}
      </p>
      <BullionPlannerClient items={[...bars, ...coins]} marketCode={market.code} locale={locale} />
    </div>
  );
}
