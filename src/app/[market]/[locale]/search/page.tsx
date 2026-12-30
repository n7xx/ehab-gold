import { getCategoriesWithCounts, queryCatalog } from "@/lib/store-service";
import { getLocale, getMarket } from "@/lib/format";
import { refreshCatalogTables } from "@/lib/pg-sync";
import { CatalogClient } from "@/components/CatalogClient";
import { parseDecimalInput } from "@/lib/arabic";
import { validateBudgetRange } from "@/lib/pricing";
import Link from "next/link";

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

  const minEgp = sp.minPrice ? parseDecimalInput(sp.minPrice) : 0;
  const maxEgp = sp.maxPrice ? parseDecimalInput(sp.maxPrice) : Number.MAX_SAFE_INTEGER;
  const rangeInvalid =
    (sp.minPrice !== undefined || sp.maxPrice !== undefined) && !validateBudgetRange(minEgp, maxEgp).ok;
  const filtersForClient = rangeInvalid ? { ...sp, minPrice: undefined, maxPrice: undefined } : sp;
  const clearRangeParams = new URLSearchParams();
  Object.entries(filtersForClient).forEach(([k, v]) => { if (v) clearRangeParams.set(k, v); });
  const clearRangeHref = `/${m.code}/${loc}/search${clearRangeParams.toString() ? `?${clearRangeParams}` : ""}`;

  const res = queryCatalog({
    market: m.code,
    q: sp.q ?? "",
    category: sp.category,
    karat: sp.karat ? (parseDecimalInput(sp.karat) ?? undefined) : undefined,
    minPriceMinor: !rangeInvalid && sp.minPrice && minEgp !== null ? Math.round(minEgp * 100) || undefined : undefined,
    maxPriceMinor: !rangeInvalid && sp.maxPrice && maxEgp !== null && maxEgp !== Number.MAX_SAFE_INTEGER ? Math.round(maxEgp * 100) || undefined : undefined,
    sort: (sp.sort as "relevance" | "newest" | "price_asc" | "price_desc" | "weight_asc" | "weight_desc" | "workmanship_asc") ?? "relevance",
    color: sp.color,
    availability: sp.availability,
    branchSlug: sp.branch,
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
                ? "نطاق السعر في الرابط غير صحيح وغير مطبّق على النتائج دي. عدّليه من الفلاتر أو شيليه بس."
                : "The price range in this link is invalid and is NOT applied to these results. Adjust it in the filters or remove only it."}
            </span>
            <Link href={clearRangeHref} className="btn btn-outline btn-sm">
              {loc === "ar" ? "إزالة النطاق غير الصحيح بس" : "Remove only the invalid range"}
            </Link>
          </div>
        </div>
      )}
    <CatalogClient
      items={res.items}
      total={res.total}
      page={res.page}
      totalPages={res.totalPages}
      categories={categories.map((c) => ({ ...c, product_count: res.categoryCounts[c.slug] ?? 0 }))}
      parsedQuery={res.parsedQuery}
      initialFilters={filtersForClient}
      marketCode={m.code}
      locale={loc}
      headingAr={sp.q ? `نتائج البحث عن «${sp.q}»` : "البحث الذكي في الكتالوج"}
      headingEn={sp.q ? `Search results for "${sp.q}"` : "Smart Catalog Search"}
      subAr="يدعم المرادفات العربية (دبله/محبس، غويشة/غوايش، حلق/أقراط) والأرقام العربية والبحث المباشر بالرمز."
      subEn="Supports Arabic synonyms, Arabic-Indic digits, budget caps, and direct SKU lookup."
    />
    </>
  );
}
