"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { formatGrams, formatMoney, type Locale, type MarketCode } from "@/lib/format";
import type { CatalogItemView } from "@/lib/store-service";

export function BullionPlannerClient({
  items,
  marketCode,
  locale,
}: {
  items: CatalogItemView[];
  marketCode: MarketCode;
  locale: Locale;
}) {
  const isAr = locale === "ar";
  const base = `/${marketCode}/${locale}`;
  const [budgetEgp, setBudgetEgp] = useState(100000);
  const budgetMinor = budgetEgp * 100;

  // Strategy A: Largest weights first (lowest overhead per gram)
  const maxPurePlan = useMemo(() => {
    const sorted = [...items].sort((a, b) => b.billableMicroGrams - a.billableMicroGrams);
    const chosen: Array<{ item: CatalogItemView; qty: number }> = [];
    let rem = budgetMinor;
    for (const it of sorted) {
      if (it.priceMinor <= 0 || it.priceMinor > rem) continue;
      const qty = Math.min(3, Math.floor(rem / it.priceMinor));
      if (qty > 0) {
        chosen.push({ item: it, qty });
        rem -= qty * it.priceMinor;
      }
    }
    return { chosen, total: budgetMinor - rem, remaining: rem };
  }, [items, budgetMinor]);

  // Strategy B: Smaller fractions for flexible partial resale
  const flexiblePlan = useMemo(() => {
    const sorted = [...items].filter((x) => x.billableMicroGrams <= 10000).sort((a, b) => b.priceMinor - a.priceMinor);
    const chosen: Array<{ item: CatalogItemView; qty: number }> = [];
    let rem = budgetMinor;
    for (const it of sorted) {
      if (it.priceMinor <= 0 || it.priceMinor > rem) continue;
      const qty = Math.min(4, Math.floor(rem / it.priceMinor));
      if (qty > 0) {
        chosen.push({ item: it, qty });
        rem -= qty * it.priceMinor;
      }
    }
    return { chosen, total: budgetMinor - rem, remaining: rem };
  }, [items, budgetMinor]);

  const renderPlan = (title: string, desc: string, plan: typeof maxPurePlan) => (
    <div className="panel">
      <h2 style={{ fontSize: "1.2rem", marginBottom: 4 }}>{title}</h2>
      <p className="text-xs text-muted mb-4">{desc}</p>
      {plan.chosen.length === 0 ? (
        <p className="text-sm text-secondary">{isAr ? "الميزانية أقل من أصغر سبيكة متاحة حاليًا." : "Budget is below the smallest available bar."}</p>
      ) : (
        <div className="flex-col gap-2 text-sm">
          {plan.chosen.map(({ item, qty }) => (
            <div key={item.id} className="flex justify-between items-center gap-2">
              <Link href={`${base}/products/${item.slug}`} className="btn-link">
                {qty} × {isAr ? item.nameAr : item.nameEn}
              </Link>
              <bdi className="tabular font-semibold">{formatMoney(item.priceMinor * qty, locale)}</bdi>
            </div>
          ))}
          <hr className="divider" />
          <div className="flex justify-between font-bold">
            <span>{isAr ? "الإجمالي" : "Total"}</span>
            <bdi className="tabular text-gold">{formatMoney(plan.total, locale)}</bdi>
          </div>
          <div className="flex justify-between text-xs text-muted">
            <span>{isAr ? "المتبقي غير المستخدم" : "Unspent"}</span>
            <bdi className="tabular">{formatMoney(plan.remaining, locale)}</bdi>
          </div>
          <div className="flex justify-between text-xs text-emerald">
            <span>{isAr ? "إجمالي الوزن" : "Total Weight"}</span>
            <bdi className="tabular font-semibold">
              {formatGrams(plan.chosen.reduce((a, x) => a + x.item.billableMicroGrams * x.qty, 0), locale)}
            </bdi>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div>
      <div className="panel mb-6" style={{ maxWidth: 420 }}>
        <label className="field-label" htmlFor="planner-budget">{isAr ? "ميزانية الادخار (ج.م)" : "Savings Budget (EGP)"}</label>
        <input id="planner-budget" className="input tabular font-bold mt-2" type="number" step={5000} min={5000} value={budgetEgp} onChange={(e) => setBudgetEgp(Number(e.target.value) || 0)} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 24 }}>
        {renderPlan(
          isAr ? "خطة أعلى وزن ذهب صافي" : "Max Pure Gold Weight",
          isAr ? "أوزان أكبر لتقليل المصنعية النسبية لكل جرام." : "Larger bars minimizing per-gram overhead.",
          maxPurePlan
        )}
        {renderPlan(
          isAr ? "خطة الأجزاء الصغيرة (مرونة البيع الجزئي)" : "Small Denominations (Flexible Resale)",
          isAr ? "أوزان صغيرة حتى 10 جم لتسهيل التسييل الجزئي عند الحاجة." : "Units ≤ 10g for easy partial liquidation.",
          flexiblePlan
        )}
      </div>
    </div>
  );
}
