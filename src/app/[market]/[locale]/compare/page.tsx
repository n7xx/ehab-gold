"use client";

import React, { useEffect, useState } from "react";
import { ProductImage as Image } from "@/components/ProductImage";
import Link from "next/link";
import { Scale, Trash2 } from "lucide-react";
import { formatGrams, formatMoney, type Locale, type MarketCode } from "@/lib/format";
import { useStore } from "@/components/StoreProvider";

interface CmpDetail {
  product: { id: string; slug: string; nameAr: string; nameEn: string; karat: number; pieceCount: number; imageUrl: string; supplierAllInclusive: boolean };
  variants: Array<{ billableMicroGrams: number; priceMinor: number; workmanshipMinor: number; effectivePerGramMinor: number; branchNameAr: string; branchNameEn: string; labelAr: string }>;
}

export default function ComparePage({ params }: { params: Promise<{ market: string; locale: string }> }) {
  const [mCode, setMCode] = useState<MarketCode>("eg");
  const [locale, setLocale] = useState<Locale>("ar");
  const { compareIds, toggleCompare, clearCompare } = useStore();
  const [details, setDetails] = useState<CmpDetail[]>([]);

  useEffect(() => {
    params.then((p) => {
      setMCode(p.market === "sa" ? "sa" : "eg");
      setLocale(p.locale === "en" ? "en" : "ar");
    });
  }, [params]);

  useEffect(() => {
    if (compareIds.length === 0) return;
    Promise.all(
      compareIds.map((id) => fetch(`/api/v1/products/${encodeURIComponent(id)}`).then((r) => (r.ok ? r.json() : null)))
    ).then((res) => setDetails(res.filter(Boolean)));
  }, [compareIds]);

  const isAr = locale === "ar";
  const base = `/${mCode}/${locale}`;

  return (
    <div className="container section-tight">
      <div className="section-header">
        <div>
          <span className="eyebrow">{isAr ? "مقارنة القطع" : "Compare Pieces"}</span>
          <h1 className="section-title">{isAr ? "قارني حتى 4 قطع جنبًا إلى جنب" : "Compare Up to 4 Pieces"}</h1>
        </div>
        {details.length > 0 && (
          <button type="button" className="btn btn-outline btn-sm" onClick={clearCompare}>
            <Trash2 size={14} /> {isAr ? "مسح الكل" : "Clear All"}
          </button>
        )}
      </div>

      {details.length === 0 ? (
        <div className="panel" style={{ textAlign: "center", padding: "48px 24px" }}>
          <Scale size={36} color="#79531D" style={{ margin: "0 auto 12px" }} />
          <p className="text-secondary">{isAr ? "أضيفي قطعًا من الكتالوج باستخدام أيقونة الميزان للمقارنة." : "Add pieces from the catalog using the compare icon."}</p>
          <Link href={`${base}/shop`} className="btn btn-dark btn-sm">{isAr ? "تصفح الكتالوج" : "Browse Catalog"}</Link>
        </div>
      ) : (
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>{isAr ? "المواصفة" : "Specification"}</th>
                {details.map((d) => (
                  <th key={d.product.id} style={{ minWidth: 190 }}>
                    <Image src={d.product.imageUrl} alt="" style={{ width: 72, height: 88, objectFit: "cover", borderRadius: 2, marginBottom: 8 }}  width={72} height={88} />
                    <div><Link href={`${base}/products/${d.product.slug}`} className="btn-link">{isAr ? d.product.nameAr : d.product.nameEn}</Link></div>
                    <button type="button" className="text-xs text-burgundy" style={{ background: "none", border: "none", padding: 0, cursor: "pointer", marginTop: 4 }} onClick={() => toggleCompare(d.product.id)}>
                      {isAr ? "إزالة" : "Remove"}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="font-semibold">{isAr ? "السعر النهائي" : "Final Price"}</td>
                {details.map((d) => <td key={d.product.id} className="tabular font-bold text-gold">{formatMoney(d.variants[0]?.priceMinor ?? 0, locale)}</td>)}
              </tr>
              <tr>
                <td className="font-semibold">{isAr ? "الوزن الصافي" : "Billable Weight"}</td>
                {details.map((d) => <td key={d.product.id} className="tabular">{formatGrams(d.variants[0]?.billableMicroGrams ?? 0, locale)}</td>)}
              </tr>
              <tr>
                <td className="font-semibold">{isAr ? "المصنعية" : "Workmanship"}</td>
                {details.map((d) => <td key={d.product.id} className="tabular">{d.product.supplierAllInclusive ? (isAr ? "مشمولة" : "Included") : formatMoney(d.variants[0]?.workmanshipMinor ?? 0, locale)}</td>)}
              </tr>
              <tr>
                <td className="font-semibold">{isAr ? "سعر الجرام شامل" : "All-in / Gram"}</td>
                {details.map((d) => <td key={d.product.id} className="tabular">{formatMoney(d.variants[0]?.effectivePerGramMinor ?? 0, locale)}</td>)}
              </tr>
              <tr>
                <td className="font-semibold">{isAr ? "عدد القطع" : "Pieces"}</td>
                {details.map((d) => <td key={d.product.id}>{d.product.pieceCount}</td>)}
              </tr>
              <tr>
                <td className="font-semibold">{isAr ? "التوفر" : "Availability"}</td>
                {details.map((d) => <td key={d.product.id} className="text-xs">{isAr ? d.variants[0]?.branchNameAr : d.variants[0]?.branchNameEn}</td>)}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
