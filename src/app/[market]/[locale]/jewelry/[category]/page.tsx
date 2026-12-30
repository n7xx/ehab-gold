import { notFound } from "next/navigation";
import { getCategoriesWithCounts, queryCatalog } from "@/lib/store-service";
import { getLocale, getMarket } from "@/lib/format";
import { refreshCatalogTables } from "@/lib/pg-sync";
import { CatalogClient } from "@/components/CatalogClient";
import { parseDecimalInput } from "@/lib/arabic";
import { validateBudgetRange } from "@/lib/pricing";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function JewelryCategoryPage({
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

  const minEgp = sp.minPrice ? parseDecimalInput(sp.minPrice) : 0;
  const maxEgp = sp.maxPrice ? parseDecimalInput(sp.maxPrice) : Number.MAX_SAFE_INTEGER;
  const rangeInvalid =
    (sp.minPrice !== undefined || sp.maxPrice !== undefined) && !validateBudgetRange(minEgp, maxEgp).ok;
  const filtersForClient = rangeInvalid ? { ...sp, minPrice: undefined, maxPrice: undefined } : sp;
  const clearRangeParams = new URLSearchParams();
  Object.entries(filtersForClient).forEach(([k, v]) => { if (v && k !== "category") clearRangeParams.set(k, v); });
  const clearRangeHref = `/${m.code}/${loc}/jewelry/${category}${clearRangeParams.toString() ? `?${clearRangeParams}` : ""}`;

  const res = queryCatalog({
    market: m.code,
    q: sp.q,
    category,
    karat: sp.karat ? (parseDecimalInput(sp.karat) ?? undefined) : undefined,
    color: sp.color,
    minPriceMinor: !rangeInvalid && sp.minPrice && minEgp !== null ? Math.round(minEgp * 100) : undefined,
    maxPriceMinor: !rangeInvalid && sp.maxPrice && maxEgp !== null && maxEgp !== Number.MAX_SAFE_INTEGER ? Math.round(maxEgp * 100) : undefined,
    availability: sp.availability,
    sort: (sp.sort as "relevance" | "newest" | "price_asc" | "price_desc" | "weight_asc" | "weight_desc" | "workmanship_asc") ?? "relevance",
    page: sp.page ? Math.max(1, Math.floor(parseDecimalInput(sp.page) ?? 1)) : 1,
    limit: 24,
  });

  return (
    <>
      {rangeInvalid && (
        <div className="container section-tight">
          <div className="callout callout-error" role="alert">
            <span>
              {loc === "ar"
                ? "نطاق السعر في الرابط غير صحيح وغير مطبّق على النتائج دي."
                : "The price range in this link is invalid and is NOT applied to these results."}
            </span>
            <Link href={clearRangeHref} className="btn btn-outline btn-sm">
              {loc === "ar" ? "إزالة النطاق غير الصحيح بس" : "Remove only the invalid range"}
            </Link>
          </div>
        </div>
      )}
    <CatalogClient
      key={category}
      items={res.items}
      total={res.total}
      page={res.page}
      totalPages={res.totalPages}
      categories={categories.map((c) => ({ ...c, product_count: res.categoryCounts[c.slug] ?? 0 }))}
      parsedQuery={res.parsedQuery}
      initialFilters={{ ...filtersForClient, category }}
      marketCode={m.code}
      locale={loc}
      headingAr={cat?.name_ar ?? category}
      headingEn={cat?.name_en ?? category}
      subAr={cat?.description_ar}
      subEn={cat?.description_en}
    />
    </>
  );
}
