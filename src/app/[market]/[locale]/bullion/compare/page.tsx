import Link from "next/link";
import { queryCatalog } from "@/lib/store-service";
import { refreshCatalogTables } from "@/lib/pg-sync";
import { formatGrams, formatMoney, getLocale, getMarket } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function BullionComparePage({
  params,
  searchParams,
}: {
  params: Promise<{ market: string; locale: string }>;
  searchParams: Promise<{ sort?: string }>;
}) {
  const { market: mCode, locale: lCode } = await params;
  const sp = await searchParams;
  const market = getMarket(mCode);
  const locale = getLocale(lCode);
  const isAr = locale === "ar";
  const base = `/${market.code}/${locale}`;

  await refreshCatalogTables();
  const bars = queryCatalog({ category: "bars", limit: 20, sort: "weight_asc" }).items;
  const coins = queryCatalog({ category: "coins", limit: 20, sort: "weight_asc" }).items;
  const sortKey = ["weight", "perGram", "price"].includes(sp.sort ?? "") ? sp.sort : "weight";
  const all = [...bars, ...coins].sort((a, b) =>
    sortKey === "perGram" ? a.effectivePerGramMinor - b.effectivePerGramMinor
    : sortKey === "price" ? a.priceMinor - b.priceMinor
    : a.billableMicroGrams - b.billableMicroGrams || a.effectivePerGramMinor - b.effectivePerGramMinor
  );

  return (
    <div className="container section-tight">
      <span className="eyebrow">{isAr ? "مقارنة السبائك والجنيهات" : "Bullion Comparison"}</span>
      <h1 className="section-title mb-2">{isAr ? "قارن التكلفة النهائية للجرام قبل الشراء" : "Compare Final All-In Per-Gram Cost"}</h1>
      <p className="text-sm text-secondary mb-6">
        {isAr ? "لا تتكرر المصنعية على السبائك شاملة التسعير من المورد. عيار 24 نقاؤه أعلى من 21، فتكلفة الجرام بينهما لا تُقارن كأنهما نفس المعدن. لا وعود ربح أو توصية استثمارية." : "Supplier all-inclusive bars never double-charge workmanship. 24K is purer than 21K, so per-gram costs are not like-for-like. No return promises or investment advice."}
      </p>
      <div className="flex gap-2 flex-wrap mb-4" role="group" aria-label={isAr ? "فرز المقارنة" : "Sort comparison"}>
        {([["weight", "بالوزن"], ["perGram", "بتكلفة الجرام"], ["price", "بالسعر الكامل"]] as const).map(([k, ar]) => (
          <Link key={k} href={`?sort=${k}`} className={`tab-pill ${sortKey === k ? "active" : ""}`} aria-current={sortKey === k ? "true" : undefined}>
            {isAr ? ar : k}
          </Link>
        ))}
        <Link href={`${base}/bullion/planner`} className="btn btn-outline btn-sm">{isAr ? "مخطط الميزانية" : "Budget planner"}</Link>
      </div>
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>{isAr ? "المنتج" : "Item"}</th>
              <th>{isAr ? "العيار" : "Karat"}</th>
              <th>{isAr ? "الوزن" : "Weight"}</th>
              <th>{isAr ? "السعر الكامل" : "Final Price"}</th>
              <th>{isAr ? "قيمة الذهب الصافي" : "Net Gold Value"}</th>
              <th>{isAr ? "المصنعية المضافة" : "Added Workmanship"}</th>
              <th>{isAr ? "التكلفة النهائية للجرام" : "All-In / Gram"}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {all.map((b) => (
              <tr key={b.id}>
                <td className="font-semibold">{isAr ? b.nameAr : b.nameEn}<div className="text-xs text-muted">{b.skuPrefix} • {b.supplierAllInclusive ? (isAr ? "تغليف/تسعير مورد شامل" : "Supplier all-inclusive") : (isAr ? "مصنعية مضافة منفصلة" : "Workmanship added separately")}</div></td>
                <td>{b.karat}K</td>
                <td className="tabular">{formatGrams(b.billableMicroGrams, locale)}</td>
                <td className="tabular font-bold">{formatMoney(b.priceMinor, locale, b.currency)}</td>
                <td className="tabular">{formatMoney(b.metalMinor, locale, b.currency)}</td>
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
