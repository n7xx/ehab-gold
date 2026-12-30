import { getCategoriesWithCounts, queryCatalog } from "@/lib/store-service";
import { getLocale, getMarket } from "@/lib/format";
import { refreshCatalogTables } from "@/lib/pg-sync";
import { CatalogClient } from "@/components/CatalogClient";
import { validateBudgetRange } from "@/lib/pricing";
import { parseDecimalInput } from "@/lib/arabic";
import Link from "next/link";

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

  // EG-005: an invalid price range in the URL is explained, never a
  // silent zero-result page. The invalid filter is dropped, not applied.
  const hasPriceRange = sp.minPrice !== undefined || sp.maxPrice !== undefined;
  const minEgp = sp.minPrice ? parseDecimalInput(sp.minPrice) : 0;
  const maxEgp = sp.maxPrice ? parseDecimalInput(sp.maxPrice) : Number.MAX_SAFE_INTEGER;
  const range = hasPriceRange ? validateBudgetRange(minEgp, maxEgp) : null;
  const rangeInvalid = range !== null && !range.ok;
  const karatNum = sp.karat ? (parseDecimalInput(sp.karat) ?? undefined) : undefined;
  const pageNum = sp.page ? (parseDecimalInput(sp.page) ?? 1) : 1;
  // UX-007: an invalid range is dropped AND removed from the filter state,
  // so no active chip can imply it was applied. Other filters survive.
  const filtersForClient = rangeInvalid ? { ...sp, minPrice: undefined, maxPrice: undefined } : sp;
  const clearRangeParams = new URLSearchParams();
  Object.entries(filtersForClient).forEach(([k, v]) => { if (v) clearRangeParams.set(k, v); });
  const clearRangeHref = `/${m.code}/${loc}/shop${clearRangeParams.toString() ? `?${clearRangeParams}` : ""}`;

  const res = queryCatalog({
    market: m.code,
    q: sp.q,
    category: sp.category,
    karat: karatNum !== undefined && [14, 18, 21, 22, 24].includes(karatNum) ? karatNum : undefined,
    color: sp.color,
    minPriceMinor: !rangeInvalid && sp.minPrice && minEgp !== null ? Math.round(minEgp * 100) : undefined,
    maxPriceMinor: !rangeInvalid && sp.maxPrice && maxEgp !== null && maxEgp !== Number.MAX_SAFE_INTEGER ? Math.round(maxEgp * 100) : undefined,
    availability: sp.availability,
    sort: (sp.sort as "relevance" | "newest" | "price_asc" | "price_desc" | "weight_asc" | "weight_desc" | "workmanship_asc") ?? "relevance",
    page: Number.isInteger(pageNum) && pageNum > 0 ? pageNum : 1,
    limit: 24,
  });

  return (
    <>
      {rangeInvalid && (
        <div className="container section-tight">
          <div className="callout callout-error" role="alert">
            <span>
              {loc === "ar"
                ? "نطاق السعر في الرابط غير صحيح (الحد الأدنى أكبر من الأقصى أو قيمة غير صالحة)، فعرضنا الكتالوج من غير فلتر السعر. عدّل النطاق من فلاتر المتجر."
                : "The price range in this link is invalid (minimum above maximum or a bad value), so the catalog is shown without the price filter. Adjust the range in the shop filters."}
            </span>
            <Link href={clearRangeHref} className="btn btn-outline btn-sm">
              {loc === "ar" ? "إزالة النطاق غير الصحيح بس" : "Remove only the invalid range"}
            </Link>
          </div>
        </div>
      )}
    <CatalogClient
      key="shop"
      items={res.items}
      total={res.total}
      page={res.page}
      totalPages={res.totalPages}
      categories={categories.map((c) => ({ ...c, product_count: res.categoryCounts[c.slug] ?? 0 }))}
      parsedQuery={res.parsedQuery}
      initialFilters={filtersForClient}
      marketCode={m.code}
      locale={loc}
      headingAr="كل الذهب والمجوهرات"
      headingEn="All Gold & Jewelry"
      subAr="تشكيلة عرض من المشغولات والسبائك بأسعار مفصلة حسب العيار والوزن والمصنعية."
      subEn="A demonstration collection with itemized pricing by karat, weight, and workmanship."
    />
    </>
  );
}
