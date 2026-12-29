"use client";

import React, { useState } from "react";
import { parseDecimalInput } from "@/lib/arabic";
import { formatMoney, type Locale } from "@/lib/format";

export function GoldCalculatorClient({
  rates,
  locale,
}: {
  rates: Record<number, { sell: number; buy: number }>;
  locale: Locale;
}) {
  const isAr = locale === "ar";
  const [karat, setKarat] = useState(21);
  const [weightStr, setWeightStr] = useState("5.00");
  const [workPerGram, setWorkPerGram] = useState("200");
  const [budgetStr, setBudgetStr] = useState("50000");

  const weight = parseDecimalInput(weightStr) ?? 0;
  const workG = parseDecimalInput(workPerGram) ?? 0;
  const rateSellMinor = rates[karat]?.sell ?? 400000;
  const rateBuyMinor = rates[karat]?.buy ?? 396000;

  const metalMinor = Math.round(weight * rateSellMinor);
  const workMinor = Math.round(weight * workG * 100);
  const totalMinor = metalMinor + workMinor;

  const budgetMinor = (parseDecimalInput(budgetStr) ?? 0) * 100;
  const estGramsForBudget = rateSellMinor + workG * 100 > 0 ? budgetMinor / (rateSellMinor + workG * 100) : 0;
  const resaleEstMinor = Math.round(weight * rateBuyMinor);

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 24 }}>
      <div className="panel">
        <h2 style={{ fontSize: "1.2rem", marginBottom: 14 }}>{isAr ? "احسب تكلفة قطعة بالوزن" : "Estimate Piece Cost by Weight"}</h2>
        <div className="flex-col gap-3">
          <div className="field">
            <label className="field-label">{isAr ? "العيار" : "Karat"}</label>
            <select className="select" value={karat} onChange={(e) => setKarat(Number(e.target.value))}>
              <option value={24}>24K</option>
              <option value={21}>21K</option>
              <option value={18}>18K</option>
              <option value={14}>14K</option>
            </select>
          </div>
          <div className="field">
            <label className="field-label">{isAr ? "الوزن الصافي (يقبل ٢٫٥ أو 2.5)" : "Net Weight (grams)"}</label>
            <input className="input tabular" value={weightStr} onChange={(e) => setWeightStr(e.target.value)} />
          </div>
          <div className="field">
            <label className="field-label">{isAr ? "المصنعية التقديرية للجرام (ج.م)" : "Est. Workmanship / gram (EGP)"}</label>
            <input className="input tabular" value={workPerGram} onChange={(e) => setWorkPerGram(e.target.value)} />
          </div>
          <div className="panel-ivory mt-2">
            <div className="flex justify-between text-sm"><span>{isAr ? "المعدن" : "Metal"}</span><bdi className="tabular">{formatMoney(metalMinor, locale)}</bdi></div>
            <div className="flex justify-between text-sm"><span>{isAr ? "المصنعية" : "Workmanship"}</span><bdi className="tabular">{formatMoney(workMinor, locale)}</bdi></div>
            <hr className="divider" />
            <div className="flex justify-between font-bold text-lg"><span>{isAr ? "الإجمالي التقريبي" : "Estimated Total"}</span><bdi className="tabular text-gold">{formatMoney(totalMinor, locale)}</bdi></div>
          </div>
        </div>
      </div>

      <div className="panel">
        <h2 style={{ fontSize: "1.2rem", marginBottom: 14 }}>{isAr ? "كام جرام تشتري بميزانيتك؟" : "Grams for Your Budget"}</h2>
        <div className="field mb-3">
          <label className="field-label">{isAr ? "الميزانية (ج.م)" : "Budget (EGP)"}</label>
          <input className="input tabular" value={budgetStr} onChange={(e) => setBudgetStr(e.target.value)} />
        </div>
        <div className="panel-ivory mb-4">
          <div className="text-xs text-muted">{isAr ? `الوزن التقريبي عيار ${karat} شامل المصنعية:` : `Estimated ${karat}K weight incl. workmanship:`}</div>
          <div className="tabular font-bold" style={{ fontSize: "1.8rem", color: "var(--charcoal)" }}>
            <bdi>{estGramsForBudget.toFixed(2)} {isAr ? "جم" : "g"}</bdi>
          </div>
        </div>

        <h3 style={{ fontSize: "1.05rem", marginBottom: 8 }}>{isAr ? "تقدير أولي لإعادة بيع ذهب قديم" : "Indicative Old-Gold Resale"}</h3>
        <p className="text-xs text-muted mb-2">
          {isAr ? "الفحص الفعلي بالميزان في فرع السيوف هو الذي يحسم الوزن الصافي بعد استبعاد الفصوص." : "Final valuation is determined upon physical weighing & stone deduction in-branch."}
        </p>
        <div className="flex justify-between font-bold text-emerald">
          <span>{isAr ? `قيمة تقديرية لـ ${weight.toFixed(2)} جم (${karat}K)` : `Est. resale for ${weight.toFixed(2)}g (${karat}K)`}</span>
          <bdi className="tabular">{formatMoney(resaleEstMinor, locale)}</bdi>
        </div>
      </div>
    </div>
  );
}
