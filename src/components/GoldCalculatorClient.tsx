"use client";

import React, { useState } from "react";
import { parseDecimalInput } from "@/lib/arabic";
import { formatMoney, type Locale } from "@/lib/format";
import { rateStatusLabel, type RateFreshness } from "@/lib/gold-rate";
import { validateCalculatorField, type CalculatorFieldError } from "@/lib/pricing";

export function GoldCalculatorClient({
  rates,
  locale,
  rateStatus,
  rateTimestamp,
}: {
  rates: Record<number, { sell: number; buy: number }>;
  locale: Locale;
  /** Freshness of the snapshot behind `rates` (EG-010/EG-018). */
  rateStatus?: RateFreshness;
  rateTimestamp?: string;
}) {
  const isAr = locale === "ar";
  const [karat, setKarat] = useState(21);
  const [weightStr, setWeightStr] = useState("5.00");
  const [workPerGram, setWorkPerGram] = useState("200");
  const [budgetStr, setBudgetStr] = useState("50000");

  const weight = parseDecimalInput(weightStr);
  const workG = parseDecimalInput(workPerGram);
  const budget = parseDecimalInput(budgetStr);

  const weightError = validateCalculatorField(weightStr, weight, { max: 10000 });
  const workError = validateCalculatorField(workPerGram, workG, { allowZero: true, max: 100000 });
  const budgetError = validateCalculatorField(budgetStr, budget, { max: 100000000 });

  const rate = rates[karat];
  const rateMissing = !rate || rate.sell <= 0 || rate.buy <= 0;
  const pieceValid = !weightError && !workError && !rateMissing && weight !== null && workG !== null;
  const budgetValid = !budgetError && !workError && !rateMissing && budget !== null && workG !== null;

  const metalMinor = pieceValid ? Math.round(weight * rate.sell) : null;
  const workMinor = pieceValid ? Math.round(weight * workG * 100) : null;
  const totalMinor = metalMinor !== null && workMinor !== null ? metalMinor + workMinor : null;
  const resaleEstMinor = pieceValid ? Math.round(weight * rate.buy) : null;
  const estGramsForBudget =
    budgetValid && rate.sell + workG * 100 > 0 ? (budget * 100) / (rate.sell + workG * 100) : null;

  const errorText = (err: CalculatorFieldError | null, fieldAr: string, fieldEn: string) => {
    if (!err) return null;
    if (isAr) {
      return err === "required"
        ? `اكتبي ${fieldAr}.`
        : err === "negative"
          ? `${fieldAr} لا يمكن أن يكون سالبًا. اكتبي قيمة موجبة.`
          : err === "zero"
            ? `${fieldAr} يجب أن يكون أكبر من صفر.`
            : err === "too_large"
              ? `${fieldAr} أكبر من الحد المسموح للحاسبة.`
              : `${fieldAr} غير صحيح. اكتبي رقمًا مثل 2.5 أو ٢٫٥.`;
    }
    return err === "required"
      ? `Enter ${fieldEn}.`
      : err === "negative"
        ? `${fieldEn} cannot be negative. Enter a positive value.`
        : err === "zero"
          ? `${fieldEn} must be greater than zero.`
          : err === "too_large"
            ? `${fieldEn} exceeds the calculator limit.`
            : `${fieldEn} is invalid. Enter a number such as 2.5.`;
  };

  const unavailable = isAr ? "غير متاح حتى تصحيح المدخلات" : "Unavailable until inputs are fixed";

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 24 }}>
      <div className="panel">
        <h2 style={{ fontSize: "1.2rem", marginBottom: 14 }}>{isAr ? "احسب تكلفة قطعة بالوزن" : "Estimate Piece Cost by Weight"}</h2>
        {rateStatus && (
          <p className="text-xs text-muted mb-3">
            {rateStatusLabel(rateStatus, locale)}
            {rateTimestamp ? ` • ${new Date(rateTimestamp).toLocaleString(isAr ? "ar-EG" : "en-GB", { timeZone: "Africa/Cairo" })} ${isAr ? "بتوقيت القاهرة" : "Cairo time"}` : ""}
          </p>
        )}
        {rateMissing && (
          <div className="callout callout-error mb-3" role="alert">
            {isAr ? "سعر هذا العيار غير متاح حاليًا، فلا نحسب برقم افتراضي." : "This karat rate is unavailable, so no placeholder number is used."}
          </div>
        )}
        <div className="flex-col gap-3">
          <div className="field">
            <label className="field-label" htmlFor="calc-karat">{isAr ? "العيار" : "Karat"}</label>
            <select id="calc-karat" className="select" value={karat} onChange={(e) => setKarat(Number(e.target.value))}>
              <option value={24}>24K</option>
              <option value={21}>21K</option>
              <option value={18}>18K</option>
              <option value={14}>14K</option>
            </select>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="calc-weight">{isAr ? "الوزن الصافي (يقبل ٢٫٥ أو 2.5)" : "Net Weight (grams)"}</label>
            <input
              id="calc-weight"
              className="input tabular"
              inputMode="decimal"
              value={weightStr}
              onChange={(e) => setWeightStr(e.target.value)}
              aria-invalid={!!weightError}
              aria-describedby={weightError ? "calc-weight-error" : undefined}
            />
            {weightError && <p id="calc-weight-error" className="field-error" role="alert">{errorText(weightError, "الوزن الصافي", "Net weight")}</p>}
          </div>
          <div className="field">
            <label className="field-label" htmlFor="calc-work">{isAr ? "المصنعية التقديرية للجرام (ج.م)" : "Est. Workmanship / gram (EGP)"}</label>
            <input
              id="calc-work"
              className="input tabular"
              inputMode="decimal"
              value={workPerGram}
              onChange={(e) => setWorkPerGram(e.target.value)}
              aria-invalid={!!workError}
              aria-describedby={workError ? "calc-work-error" : undefined}
            />
            {workError && <p id="calc-work-error" className="field-error" role="alert">{errorText(workError, "المصنعية للجرام", "Workmanship per gram")}</p>}
          </div>
          {!rateMissing && (
            <p className="text-xs text-muted tabular" role="status">
              {isAr
                ? `سعر بيع المحل عيار ${karat}: ${formatMoney(rate.sell, locale)}/جم • سعر شراء المحل من العميل: ${formatMoney(rate.buy, locale)}/جم. الفرق بينهم طبيعي ومش خصم مخفي.`
                : `Store sell rate ${karat}K: ${formatMoney(rate.sell, locale)}/g • store buy-from-customer rate: ${formatMoney(rate.buy, locale)}/g.`}
            </p>
          )}
          <div className="panel-ivory mt-2" aria-live="polite">
            <div className="flex justify-between text-sm"><span>{isAr ? "المعدن" : "Metal"}</span>{metalMinor !== null ? <bdi className="tabular">{formatMoney(metalMinor, locale)}</bdi> : <span>{unavailable}</span>}</div>
            <div className="flex justify-between text-sm"><span>{isAr ? "المصنعية" : "Workmanship"}</span>{workMinor !== null ? <bdi className="tabular">{formatMoney(workMinor, locale)}</bdi> : <span>{unavailable}</span>}</div>
            <hr className="divider" />
            <div className="flex justify-between font-bold text-lg"><span>{isAr ? "الإجمالي التقريبي" : "Estimated Total"}</span>{totalMinor !== null ? <bdi className="tabular text-gold">{formatMoney(totalMinor, locale)}</bdi> : <span>{unavailable}</span>}</div>
          </div>
        </div>
      </div>

      <div className="panel">
        <h2 style={{ fontSize: "1.2rem", marginBottom: 14 }}>{isAr ? "كام جرام تشتري بميزانيتك؟" : "Grams for Your Budget"}</h2>
        <div className="field mb-3">
          <label className="field-label" htmlFor="calc-budget">{isAr ? "الميزانية (ج.م)" : "Budget (EGP)"}</label>
          <input
            id="calc-budget"
            className="input tabular"
            inputMode="decimal"
            value={budgetStr}
            onChange={(e) => setBudgetStr(e.target.value)}
            aria-invalid={!!budgetError}
            aria-describedby={budgetError ? "calc-budget-error" : undefined}
          />
          {budgetError && <p id="calc-budget-error" className="field-error" role="alert">{errorText(budgetError, "الميزانية", "Budget")}</p>}
        </div>
        <div className="panel-ivory mb-4" aria-live="polite">
          <div className="text-xs text-muted">{isAr ? `الوزن التقريبي عيار ${karat} شامل المصنعية:` : `Estimated ${karat}K weight incl. workmanship:`}</div>
          <div className="tabular font-bold" style={{ fontSize: "1.8rem", color: "var(--charcoal)" }}>
            {estGramsForBudget !== null ? <bdi>{estGramsForBudget.toFixed(2)} {isAr ? "جم" : "g"}</bdi> : <span className="text-base">{unavailable}</span>}
          </div>
        </div>

        <h3 style={{ fontSize: "1.05rem", marginBottom: 8 }}>{isAr ? "تقدير أولي لإعادة بيع ذهب قديم" : "Indicative Old-Gold Resale"}</h3>
        <p className="text-xs text-muted mb-2">
          {isAr ? "الفحص الفعلي بالميزان في فرع السيوف هو الذي يحسم الوزن الصافي بعد استبعاد الفصوص." : "Final valuation is determined upon physical weighing & stone deduction in-branch."}
        </p>
        <div className="flex justify-between font-bold text-emerald">
          <span>{pieceValid ? (isAr ? `قيمة تقديرية لـ ${weight.toFixed(2)} جم (${karat}K)` : `Est. resale for ${weight.toFixed(2)}g (${karat}K)`) : isAr ? "قيمة تقديرية لإعادة البيع" : "Est. resale value"}</span>
          {resaleEstMinor !== null ? <bdi className="tabular">{formatMoney(resaleEstMinor, locale)}</bdi> : <span>{unavailable}</span>}
        </div>
      </div>
    </div>
  );
}
