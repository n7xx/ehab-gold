import { getCategoriesWithCounts, queryCatalog } from "@/lib/store-service";
import { getLocale, getMarket } from "@/lib/format";
import { refreshCatalogTables } from "@/lib/pg-sync";
import { CatalogClient } from "@/components/CatalogClient";

export const dynamic = "force-dynamic";

export default async function ShopPage({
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
    q: sp.q,
    category: sp.category,
    karat: sp.karat ? Number(sp.karat) : undefined,
    color: sp.color,
    minPriceMinor: sp.minPrice ? Math.round(Number(sp.minPrice) * 100) : undefined,
    maxPriceMinor: sp.maxPrice ? Math.round(Number(sp.maxPrice) * 100) : undefined,
    availability: sp.availability,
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
      headingAr="كل الذهب والمجوهرات"
      headingEn="All Gold & Jewelry"
      subAr="تشكيلة عرض من المشغولات والسبائك بأسعار مفصلة حسب العيار والوزن والمصنعية."
      subEn="A demonstration collection with itemized pricing by karat, weight, and workmanship."
    />
  );
}
