import { getCategoriesWithCounts, queryCatalog } from "@/lib/store-service";
import { getLocale, getMarket } from "@/lib/format";
import { refreshCatalogTables } from "@/lib/pg-sync";
import { CatalogClient } from "@/components/CatalogClient";
import { parseDecimalInput } from "@/lib/arabic";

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
  await refreshCatalogTables();
  const categories = getCategoriesWithCounts();

  const res = queryCatalog({
    market: m.code,
    q: sp.q ?? "",
    category: sp.category,
    karat: sp.karat ? (parseDecimalInput(sp.karat) ?? undefined) : undefined,
    minPriceMinor: sp.minPrice ? Math.round((parseDecimalInput(sp.minPrice) ?? 0) * 100) || undefined : undefined,
    maxPriceMinor: sp.maxPrice ? Math.round((parseDecimalInput(sp.maxPrice) ?? 0) * 100) || undefined : undefined,
    sort: (sp.sort as "relevance" | "newest" | "price_asc" | "price_desc" | "weight_asc" | "weight_desc" | "workmanship_asc") ?? "relevance",
    color: sp.color,
    availability: sp.availability,
    branchSlug: sp.branch,
    page: sp.page ? Math.max(1, Math.floor(parseDecimalInput(sp.page) ?? 1)) : 1,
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
