import Link from "next/link";
import { queryCatalog } from "@/lib/store-service";
import { refreshCatalogTables } from "@/lib/pg-sync";
import { formatGrams, formatMoney, getLocale, getMarket } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function BullionComparePage({
  params,
}: {
  params: Promise<{ market: string; locale: string }>;
}) {
  const { market: mCode, locale: lCode } = await params;
  const market = getMarket(mCode);
  const locale = getLocale(lCode);
  const isAr = locale === "ar";
  const base = `/${market.code}/${locale}`;

  await refreshCatalogTables();
  const bars = queryCatalog({ category: "bars", limit: 20, sort: "weight_asc" }).items;
  const coins = queryCatalog({ category: "coins", limit: 20, sort: "weight_asc" }).items;
  const all = [...bars, ...coins];

  return (
    <div className="container section-tight">
      <span className="eyebrow">{isAr ? "مقارنة السبائك والجنيهات" : "Bullion Comparison"}</span>
      <h1 className="section-title mb-2">{isAr ? "قارن التكلفة النهائية للجرام قبل الشراء" : "Compare Final All-In Per-Gram Cost"}</h1>
      <p className="text-sm text-secondary mb-6">
        {isAr ? "لا تتكرر المصنعية على السبائك شاملة التسعير من المورد." : "Supplier all-inclusive bullion bars never double-charge workmanship."}
      </p>
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>{isAr ? "المنتج" : "Item"}</th>
              <th>{isAr ? "العيار" : "Karat"}</th>
              <th>{isAr ? "الوزن" : "Weight"}</th>
              <th>{isAr ? "السعر الكامل" : "Final Price"}</th>
              <th>{isAr ? "المصنعية المضافة" : "Added Workmanship"}</th>
              <th>{isAr ? "التكلفة النهائية للجرام" : "All-In / Gram"}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {all.map((b) => (
              <tr key={b.id}>
                <td className="font-semibold">{isAr ? b.nameAr : b.nameEn}</td>
                <td>{b.karat}K</td>
                <td className="tabular">{formatGrams(b.billableMicroGrams, locale)}</td>
                <td className="tabular font-bold">{formatMoney(b.priceMinor, locale, b.currency)}</td>
                <td className="tabular">
                  {b.supplierAllInclusive ? <span className="badge badge-emerald">{isAr ? "مشمولة" : "Included"}</span> : formatMoney(b.workmanshipMinor, locale, b.currency)}
                </td>
                <td className="tabular font-bold text-gold">{formatMoney(b.effectivePerGramMinor, locale, b.currency)}</td>
                <td><Link href={`${base}/products/${b.slug}`} className="btn btn-outline btn-sm">{isAr ? "عرض" : "View"}</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
