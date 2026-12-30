import { notFound } from "next/navigation";
import { getCategoriesWithCounts, queryCatalog } from "@/lib/store-service";
import { getLocale, getMarket } from "@/lib/format";
import { refreshCatalogTables } from "@/lib/pg-sync";
import { CatalogClient } from "@/components/CatalogClient";

export const dynamic = "force-dynamic";

export default async function BullionCategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ market: string; locale: string; category: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { market, locale, category } = await params;
  const sp = await searchParams;
  const m = getMarket(market);
  const loc = getLocale(locale);
  await refreshCatalogTables();
  const categories = getCategoriesWithCounts();
  const cat = categories.find((c) => c.slug === category);
  if (!cat) notFound();

  const res = queryCatalog({
    market: m.code,
    q: sp.q,
    category,
    karat: sp.karat ? Number(sp.karat) : undefined,
    minPriceMinor: sp.minPrice ? Math.round(Number(sp.minPrice) * 100) : undefined,
    maxPriceMinor: sp.maxPrice ? Math.round(Number(sp.maxPrice) * 100) : undefined,
    availability: sp.availability,
    sort: (sp.sort as "relevance" | "newest" | "price_asc" | "price_desc" | "weight_asc" | "weight_desc" | "workmanship_asc") ?? "weight_asc",
    page: sp.page ? Number(sp.page) : 1,
    limit: 24,
  });

  return (
    <CatalogClient
      key={category}
      items={res.items}
      total={res.total}
      page={res.page}
      totalPages={res.totalPages}
      categories={categories.map((c) => ({ ...c, product_count: res.categoryCounts[c.slug] ?? 0 }))}
      parsedQuery={res.parsedQuery}
      initialFilters={{ ...sp, category }}
      marketCode={m.code}
      locale={loc}
      headingAr={cat?.name_ar ?? (category === "coins" ? "جنيهات ذهبية" : "سبائك ذهبية")}
      headingEn={cat?.name_en ?? category}
      subAr={cat?.description_ar}
      subEn={cat?.description_en}
    />
  );
}
