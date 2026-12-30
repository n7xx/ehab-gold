"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { formatGrams, formatMarketTime, formatMoney, type Locale, type MarketCode } from "@/lib/format";
import { parseDecimalInput } from "@/lib/arabic";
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
  const [budgetStr, setBudgetStr] = useState("100000");
  const parsedBudget = parseDecimalInput(budgetStr);
  // UX-083: invalid input is distinct from a valid budget below the
  // smallest unit; never compute a plan from a coerced zero.
  const budgetInvalid = parsedBudget === null || parsedBudget <= 0;
  const budgetEgp = budgetInvalid ? 0 : parsedBudget;
  const budgetMinor = Math.round(budgetEgp * 100);
  // UX-034: pure-gold equivalent uses the karat purity factor only for
  // comparison; prices are never re-multiplied by purity.
  const pureMicro = (item: CatalogItemView) => Math.round((item.billableMicroGrams * item.karat) / 24);
  const smallest = items.length ? Math.min(...items.map((i) => i.priceMinor)) : null;
  const rateTimestamp = items[0]?.rateTimestamp;

  // Strategy A: Largest weights first (lowest overhead per gram)
  const maxPurePlan = useMemo(() => {
    const sorted = [...items].sort((a, b) => pureMicro(b) - pureMicro(a));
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
        <p className="text-sm text-secondary">
          {isAr ? "الميزانية أقل من أصغر قطعة متاحة حاليًا." : "Budget is below the smallest available unit."}
          {smallest ? (isAr ? ` الحد الأدنى الموثوق دلوقتي: ${formatMoney(smallest, locale)}.` : ` Current reliable minimum: ${formatMoney(smallest, locale)}.`) : ""}
        </p>
      ) : (
        <div className="flex-col gap-2 text-sm">
          {plan.chosen.map(({ item, qty }) => (
            <div key={item.id} className="flex justify-between items-center gap-2">
              <Link href={`${base}/products/${item.slug}?variantId=${encodeURIComponent(item.defaultVariantId)}`} className="btn-link">
                {qty} × {isAr ? item.nameAr : item.nameEn}
                <span className="text-xs text-muted"> • {item.karat}K • {formatGrams(item.billableMicroGrams, locale)} ({isAr ? "نقي مكافئ" : "pure equiv."} {formatGrams(pureMicro(item), locale)})</span>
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
          <div className="flex justify-between text-xs text-muted">
            <span>{isAr ? "وحدات البيع" : "Sale units"}</span>
            <bdi className="tabular font-semibold">{plan.chosen.reduce((a, x) => a + x.qty, 0)}</bdi>
          </div>
          <div className="flex justify-between text-xs text-muted">
            <span>{isAr ? "القطع الفعلية" : "Physical pieces"}</span>
            <bdi className="tabular font-semibold">{plan.chosen.reduce((a, x) => a + x.qty * x.item.pieceCount, 0)}</bdi>
          </div>
          <div className="flex justify-between text-xs text-muted">
            <span>{isAr ? "الوزن القابل للتسعير (حسب العيار)" : "Billable weight (by karat)"}</span>
            <bdi className="tabular font-semibold">
              {formatGrams(plan.chosen.reduce((a, x) => a + x.item.billableMicroGrams * x.qty, 0), locale)}
            </bdi>
          </div>
          <div className="flex justify-between text-xs text-emerald">
            <span>{isAr ? "مكافئ الذهب النقي (للمقارنة بس)" : "Pure-gold equivalent (comparison only)"}</span>
            <bdi className="tabular font-semibold">
              {formatGrams(plan.chosen.reduce((a, x) => a + pureMicro(x.item) * x.qty, 0), locale)}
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
        <input id="planner-budget" className="input tabular font-bold mt-2" inputMode="decimal" value={budgetStr} onChange={(e) => setBudgetStr(e.target.value)}
          aria-invalid={budgetInvalid} aria-describedby={budgetInvalid ? "planner-budget-error" : "planner-budget-hint"} />
        {budgetInvalid && (
          <p id="planner-budget-error" className="field-error" role="alert">
            {isAr ? "الميزانية غير صالحة. اكتبي رقمًا موجبًا مثل ١٠٠٠٠٠ أو 100000، ومش هنحسب خطة من قيمة غلط." : "Invalid budget. Enter a positive number such as 100000; no plan is computed from a bad value."}
          </p>
        )}
        <span id="planner-budget-hint" className="text-xs text-muted">
          {isAr ? "يقبل ١٠٠٠٠٠ أو 100000." : "Arabic or Latin numerals accepted."}
          {smallest ? (isAr ? ` أصغر قطعة متاحة: ${formatMoney(smallest, locale)}.` : ` Smallest available: ${formatMoney(smallest, locale)}.`) : ""}
          {rateTimestamp ? (isAr ? ` الأسعار بتوقيت القاهرة: ${formatMarketTime(rateTimestamp, locale)}.` : ` Prices as of Cairo time: ${formatMarketTime(rateTimestamp, locale)}.`) : ""}
        </span>
      </div>
      {!budgetInvalid && (
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 24 }}>
        {renderPlan(
          isAr ? "خطة أعلى مكافئ ذهب نقي" : "Max Pure-Gold Equivalent",
          isAr ? "المقارنة بمكافئ الذهب النقي بعد معامل نقاء العيار، مش بوزن الخليط. الأسعار نفسها ما بتتضربش في النقاء تاني." : "Compared by pure-gold equivalent after the karat purity factor, not alloy weight. Prices are not re-multiplied by purity.",
          maxPurePlan
        )}
        {renderPlan(
          isAr ? "خطة الأجزاء الصغيرة (مرونة البيع الجزئي)" : "Small Denominations (Flexible Resale)",
          isAr ? "أوزان صغيرة حتى 10 جم لتسهيل التسييل الجزئي عند الحاجة." : "Units ≤ 10g for easy partial liquidation.",
          flexiblePlan
        )}
      </div>
      )}
    </div>
  );
}
