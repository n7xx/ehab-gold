import { getCategoriesWithCounts, queryCatalog } from "@/lib/store-service";
import { getLocale, getMarket } from "@/lib/format";
import { refreshCatalogTables } from "@/lib/pg-sync";
import { CatalogClient } from "@/components/CatalogClient";
import { validateBudgetRange } from "@/lib/pricing";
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
  const range = hasPriceRange
    ? validateBudgetRange(
        sp.minPrice !== undefined && sp.minPrice !== "" ? Number(sp.minPrice) : 0,
        sp.maxPrice !== undefined && sp.maxPrice !== "" ? Number(sp.maxPrice) : Number.MAX_SAFE_INTEGER,
      )
    : null;
  const rangeInvalid = range !== null && !range.ok;
  const karatNum = sp.karat ? Number(sp.karat) : undefined;
  const pageNum = sp.page ? Number(sp.page) : 1;

  const res = queryCatalog({
    market: m.code,
    q: sp.q,
    category: sp.category,
    karat: karatNum !== undefined && [14, 18, 21, 22, 24].includes(karatNum) ? karatNum : undefined,
    color: sp.color,
    minPriceMinor: !rangeInvalid && sp.minPrice ? Math.round(Number(sp.minPrice) * 100) : undefined,
    maxPriceMinor: !rangeInvalid && sp.maxPrice ? Math.round(Number(sp.maxPrice) * 100) : undefined,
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
            <Link href={`/${m.code}/${loc}/shop`} className="btn btn-outline btn-sm">
              {loc === "ar" ? "مسح الفلاتر" : "Clear filters"}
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
    </>
  );
}
