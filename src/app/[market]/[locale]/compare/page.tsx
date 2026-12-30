"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ProductImage as Image } from "@/components/ProductImage";
import Link from "next/link";
import { Scale, Trash2 } from "lucide-react";
import { formatGrams, formatMarketTime, formatMoney, type Locale, type MarketCode } from "@/lib/format";
import { rateStatusLabel, type RateFreshness } from "@/lib/gold-rate";
import { useStore } from "@/components/StoreProvider";

interface CmpDetail {
  product: { id: string; slug: string; nameAr: string; nameEn: string; karat: number; pieceCount: number; imageUrl: string; supplierAllInclusive: boolean };
  variants: Array<{
    id: string;
    labelAr: string;
    labelEn: string;
    billableMicroGrams: number;
    priceMinor: number;
    workmanshipMinor: number;
    effectivePerGramMinor: number;
    branchNameAr: string;
    branchNameEn: string;
    availabilityState: string;
  }>;
  rate?: { id: string; status: RateFreshness; recordedAt: string; sourceName: string };
}

export default function ComparePage({ params }: { params: Promise<{ market: string; locale: string }> }) {
  const [mCode, setMCode] = useState<MarketCode>("eg");
  const [locale, setLocale] = useState<Locale>("ar");
  const { compareIds, storeHydrated, toggleCompare, clearCompare } = useStore();
  const [details, setDetails] = useState<CmpDetail[]>([]);
  const [missingIds, setMissingIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    params.then((p) => {
      setMCode("eg"); // Egypt only
      setLocale(p.locale === "en" ? "en" : "ar");
    });
  }, [params]);

  const load = useCallback(async (ids: string[], cancelled: () => boolean) => {
    if (ids.length === 0) {
      setDetails([]);
      setMissingIds([]);
      setLoadError(false);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(false);
    try {
      const results = await Promise.all(
        ids.map(async (id) => {
          try {
            const r = await fetch(`/api/v1/products/${encodeURIComponent(id)}`, { cache: "no-store" });
            if (r.status === 404) return { id, detail: null, missing: true };
            if (!r.ok) return { id, detail: null, missing: false };
            return { id, detail: (await r.json()) as CmpDetail, missing: false };
          } catch {
            return { id, detail: null, missing: false };
          }
        }),
      );
      if (cancelled()) return;
      // Preserve the customer's selection order, not fetch completion order.
      setDetails(results.flatMap((r) => (r.detail ? [r.detail] : [])));
      setMissingIds(results.filter((r) => r.missing).map((r) => r.id));
      setLoadError(results.some((r) => !r.detail && !r.missing));
    } finally {
      if (!cancelled()) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!storeHydrated) return;
    let cancelled = false;
    Promise.resolve().then(() => { if (!cancelled) load(compareIds, () => cancelled); });
    return () => { cancelled = true; };
  }, [compareIds, storeHydrated, reloadKey, load]);

  const isAr = locale === "ar";
  const base = `/${mCode}/${locale}`;
  const showEmpty = storeHydrated && !loading && compareIds.length === 0;
  const rate = details[0]?.rate;
  const rateBlocked = rate?.status === "demo" || rate?.status === "stale" || rate?.status === "paused";

  // Compare the first available variant, never a sold-out default silently.
  const variantOf = (d: CmpDetail) =>
    d.variants.find((v) => v.availabilityState === "in_stock") ?? d.variants[0];

  return (
    <div className="container section-tight">
      <div className="section-header">
        <div>
          <span className="eyebrow">{isAr ? "مقارنة القطع" : "Compare Pieces"}</span>
          <h1 className="section-title">{isAr ? "قارني حتى 4 قطع جنبًا إلى جنب" : "Compare Up to 4 Pieces"}</h1>
          {rate && (
            <p className="text-xs text-muted mt-1">
              {rateStatusLabel(rate.status, locale)} • {formatMarketTime(rate.recordedAt, locale)} {isAr ? "بتوقيت القاهرة" : "Cairo time"}
            </p>
          )}
        </div>
        {compareIds.length > 0 && (
          <button type="button" className="btn btn-outline btn-sm" onClick={clearCompare}>
            <Trash2 size={14} /> {isAr ? "مسح الكل" : "Clear All"}
          </button>
        )}
      </div>

      {!storeHydrated || loading ? (
        <div className="panel" style={{ textAlign: "center", padding: "48px 24px" }} aria-busy="true">
          <p className="text-secondary">{isAr ? "جار تحميل قطع المقارنة..." : "Loading comparison pieces..."}</p>
        </div>
      ) : showEmpty ? (
        <div className="panel" style={{ textAlign: "center", padding: "48px 24px" }}>
          <Scale size={36} color="#79531D" style={{ margin: "0 auto 12px" }} />
          <p className="text-secondary">{isAr ? "أضيفي قطعًا من الكتالوج باستخدام أيقونة الميزان للمقارنة." : "Add pieces from the catalog using the compare icon."}</p>
          <Link href={`${base}/shop`} className="btn btn-dark btn-sm">{isAr ? "تصفح الكتالوج" : "Browse Catalog"}</Link>
        </div>
      ) : (
        <>
          {loadError && (
            <div className="callout callout-error mb-4" role="alert">
              <span>{isAr ? "تعذر تحميل بعض قطع المقارنة. اختياراتك محفوظة." : "Some comparison pieces could not load. Your selection is preserved."}</span>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setReloadKey((k) => k + 1)}>
                {isAr ? "إعادة المحاولة" : "Retry"}
              </button>
            </div>
          )}
          {missingIds.length > 0 && (
            <div className="callout callout-warning mb-4" role="status">
              <span>
                {isAr
                  ? `${missingIds.length} قطعة مختارة لم تعد موجودة في الكتالوج.`
                  : `${missingIds.length} selected piece(s) are no longer in the catalog.`}
              </span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => missingIds.forEach((id) => toggleCompare(id))}
              >
                {isAr ? "إزالة غير الموجود" : "Remove missing"}
              </button>
            </div>
          )}
          {details.length > 0 && (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{isAr ? "المواصفة" : "Specification"}</th>
                    {details.map((d) => (
                      <th key={d.product.id} style={{ minWidth: 190 }}>
                        <Image src={d.product.imageUrl} alt="" style={{ width: 72, height: 88, objectFit: "cover", borderRadius: 2, marginBottom: 8 }} width={72} height={88} />
                        <div><Link href={`${base}/products/${d.product.slug}`} className="btn-link">{isAr ? d.product.nameAr : d.product.nameEn}</Link></div>
                        <div className="text-xs text-muted">{isAr ? variantOf(d)?.labelAr : variantOf(d)?.labelEn}</div>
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
                    {details.map((d) => (
                      <td key={d.product.id} className="tabular font-bold text-gold">
                        {rate?.status === "demo"
                          ? isAr ? "عند تحديث السوق" : "When market updates"
                          : formatMoney(variantOf(d)?.priceMinor ?? 0, locale)}
                        {rateBlocked && rate?.status !== "demo" && (
                          <span className="text-xs text-muted"> • {isAr ? "آخر سعر معروف" : "last known"}</span>
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="font-semibold">{isAr ? "الوزن الصافي" : "Billable Weight"}</td>
                    {details.map((d) => <td key={d.product.id} className="tabular">{formatGrams(variantOf(d)?.billableMicroGrams ?? 0, locale)}</td>)}
                  </tr>
                  <tr>
                    <td className="font-semibold">{isAr ? "المصنعية" : "Workmanship"}</td>
                    {details.map((d) => <td key={d.product.id} className="tabular">{d.product.supplierAllInclusive ? (isAr ? "مشمولة" : "Included") : formatMoney(variantOf(d)?.workmanshipMinor ?? 0, locale)}</td>)}
                  </tr>
                  <tr>
                    <td className="font-semibold">{isAr ? "سعر الجرام شامل" : "All-in / Gram"}</td>
                    {details.map((d) => <td key={d.product.id} className="tabular">{rate?.status === "demo" ? "—" : formatMoney(variantOf(d)?.effectivePerGramMinor ?? 0, locale)}</td>)}
                  </tr>
                  <tr>
                    <td className="font-semibold">{isAr ? "عدد القطع" : "Pieces"}</td>
                    {details.map((d) => <td key={d.product.id}>{d.product.pieceCount}</td>)}
                  </tr>
                  <tr>
                    <td className="font-semibold">{isAr ? "التوفر" : "Availability"}</td>
                    {details.map((d) => <td key={d.product.id} className="text-xs">{isAr ? variantOf(d)?.branchNameAr : variantOf(d)?.branchNameEn}</td>)}
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
