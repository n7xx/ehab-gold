import { getCategoriesWithCounts, queryCatalog } from "@/lib/store-service";
import { getLocale, getMarket } from "@/lib/format";
import { CatalogClient } from "@/components/CatalogClient";

export const dynamic = "force-dynamic";

export default async function SearchPage({
  params,
  searchParams,
}: {
  params: Promise<{ market: string; locale: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { market, locale } = await params;
  const sp = await searchParams;
  const m = getMarket(market);
  const loc = getLocale(locale);
  const categories = getCategoriesWithCounts();

  const res = queryCatalog({
    market: m.code,
    q: sp.q ?? "",
    category: sp.category,
    karat: sp.karat ? Number(sp.karat) : undefined,
    minPriceMinor: sp.minPrice ? Math.round(Number(sp.minPrice) * 100) : undefined,
    maxPriceMinor: sp.maxPrice ? Math.round(Number(sp.maxPrice) * 100) : undefined,
    sort: (sp.sort as "relevance" | "newest" | "price_asc" | "price_desc" | "weight_asc" | "weight_desc" | "workmanship_asc") ?? "relevance",
    page: sp.page ? Number(sp.page) : 1,
    limit: 24,
  });

  return (
    <CatalogClient
      items={res.items}
      total={res.total}
      page={res.page}
      totalPages={res.totalPages}
      categories={categories}
      parsedQuery={res.parsedQuery}
      initialFilters={sp}
      marketCode={m.code}
      locale={loc}
      headingAr={sp.q ? `نتائج البحث عن «${sp.q}»` : "البحث الذكي في الكتالوج"}
      headingEn={sp.q ? `Search results for "${sp.q}"` : "Smart Catalog Search"}
      subAr="يدعم المرادفات العربية (دبله/محبس، غويشة/غوايش، حلق/أقراط) والأرقام العربية والبحث المباشر بالرمز."
      subEn="Supports Arabic synonyms, Arabic-Indic digits, budget caps, and direct SKU lookup."
    />
  );
}
