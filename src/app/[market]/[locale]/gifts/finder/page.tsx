import { queryCatalog } from "@/lib/store-service";
import { refreshCatalogTables } from "@/lib/pg-sync";
import { getLocale, getMarket } from "@/lib/format";
import { GiftSteps } from "./GiftSteps";

export const dynamic = "force-dynamic";

export default async function GiftsFinderPage({
  params,
  searchParams,
}: {
  params: Promise<{ market: string; locale: string }>;
  searchParams: Promise<{ maxPrice?: string }>;
}) {
  const { market: mCode, locale: lCode } = await params;
  const sp = await searchParams;
  const m = getMarket(mCode);
  const loc = getLocale(lCode);
  const isAr = loc === "ar";

  await refreshCatalogTables();
  const items = queryCatalog({ availability: "in_stock", limit: 120 }).items;
  const initialBudget = sp.maxPrice && Number(sp.maxPrice) > 0 ? Number(sp.maxPrice) : 25000;

  return (
    <div className="container section-tight">
      <span className="eyebrow">{isAr ? "مساعد اختيار الهدية" : "Gift Finder"}</span>
      <h1 className="section-title mb-2">{isAr ? "هدية ذهب على قد المناسبة والميزانية" : "A gold gift matched to occasion and budget"}</h1>
      <p className="text-sm text-secondary mb-6">
        {isAr
          ? "أربع خطوات بسيطة، والاقتراحات من المتاح فعلًا في فرع السيوف بسعر شامل المصنعية."
          : "Four simple steps; suggestions come from actual El-Seyouf stock, workmanship included."}
      </p>
      <GiftSteps items={items} marketCode={m.code} locale={loc} initialBudgetEgp={initialBudget} />
    </div>
  );
}
