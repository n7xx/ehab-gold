import { queryCatalog } from "@/lib/store-service";
import { refreshCatalogTables } from "@/lib/pg-sync";
import { getLocale, getMarket } from "@/lib/format";
import { ProductCard } from "@/components/ProductCard";

export const dynamic = "force-dynamic";

export default async function GiftsFinderPage({
  params,
  searchParams,
}: {
  params: Promise<{ market: string; locale: string }>;
  searchParams: Promise<{ maxPrice?: string; noSize?: string }>;
}) {
  const { market: mCode, locale: lCode } = await params;
  const sp = await searchParams;
  const m = getMarket(mCode);
  const loc = getLocale(lCode);
  const isAr = loc === "ar";

  await refreshCatalogTables();
  const maxMinor = sp.maxPrice ? Number(sp.maxPrice) * 100 : 25000 * 100;
  const all = queryCatalog({ availability: "in_stock", maxPriceMinor: maxMinor, limit: 120 }).items;
  // When size is unknown, prioritize chains, pendants, earrings, coins!
  const recommended = all.filter((i) =>
    ["necklaces", "pendants", "earrings", "bracelets", "coins", "bars"].includes(i.categorySlug)
  ).slice(0, 8);

  return (
    <div className="container section-tight">
      <span className="eyebrow">{isAr ? "مساعد اختيار الهدية" : "Gift Finder"}</span>
      <h1 className="section-title mb-2">{isAr ? "هدايا أنيقة لا تحتاج لمعرفة المقاس" : "Thoughtful Gifts — No Ring Size Needed"}</h1>
      <p className="text-sm text-secondary mb-6">
        {isAr
          ? `اقتراحات متاحة الآن في فرع السيوف ضمن سقف ${Number(sp.maxPrice || 25000).toLocaleString("en-US")} ج.م (يشمل المصنعية).`
          : `Ready at El-Seyouf under ${Number(sp.maxPrice || 25000).toLocaleString("en-US")} EGP.`}
      </p>
      <div className="flex gap-2 mb-6 flex-wrap">
        {[15000, 25000, 40000, 75000].map((b) => (
          <a key={b} href={`?maxPrice=${b}`} className={`tab-pill ${Number(sp.maxPrice || 25000) === b ? "active" : ""}`}>
            {isAr ? `أقل من ${b.toLocaleString("en-US")} ج.م` : `Under ${b.toLocaleString("en-US")} EGP`}
          </a>
        ))}
      </div>
      <div className="product-grid">
        {recommended.map((item) => (
          <ProductCard key={item.id} item={item} marketCode={m.code} locale={loc} />
        ))}
      </div>
    </div>
  );
}
