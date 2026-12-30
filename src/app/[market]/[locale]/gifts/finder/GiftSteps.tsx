"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { parseDecimalInput } from "@/lib/arabic";
import { formatGrams, formatMoney, type Locale, type MarketCode } from "@/lib/format";
import type { CatalogItemView } from "@/lib/store-service";

// UX-082: only categories that provably need no size/length fit check.
// Necklaces, bracelets and anklets have a fixed length (e.g. 18 cm), so
// they must never be sold as "no size needed" when the size is unknown.
const NO_SIZE_CATS = ["pendants", "earrings", "coins", "bars"];
const OCCASIONS: Array<[string, string, string[]]> = [
  ["birthday", "عيد ميلاد", ["pendants", "earrings", "bracelets", "necklaces"]],
  ["engagement", "خطوبة", ["rings", "bands", "sets", "necklaces"]],
  ["newborn", "مولود / سبوع", ["coins", "pendants", "bracelets"]],
  ["thanks", "شكر وتقدير", ["coins", "bars", "pendants", "earrings"]],
  ["any", "مناسبة أخرى", []],
];
const RECIPIENTS: Array<[string, string, string[]]> = [
  ["mother", "الأم", ["necklaces", "pendants", "bangles", "earrings"]],
  ["partner", "الشريكة", ["rings", "necklaces", "earrings", "bracelets"]],
  ["daughter", "الابنة", ["pendants", "earrings", "bracelets", "anklets"]],
  ["sister", "الأخت", ["earrings", "pendants", "bracelets"]],
  ["any", "شخص آخر", []],
];
const STYLES: Array<[string, string, string]> = [
  ["classic", "كلاسيك", "classic"],
  ["soft", "ناعم يومي", "soft"],
  ["luxury", "فخم بارز", "luxury"],
  ["any", "أي ستايل", ""],
];

/** EG-036/057: guided gift steps. Results only from actual in-stock catalog. */
export function GiftSteps({
  items,
  marketCode,
  locale,
  initialBudgetEgp,
}: {
  items: CatalogItemView[];
  marketCode: MarketCode;
  locale: Locale;
  initialBudgetEgp: number;
}) {
  const isAr = locale === "ar";
  const base = `/${marketCode}/${locale}`;
  const [step, setStep] = useState(1);
  const [occasion, setOccasion] = useState("any");
  const [recipient, setRecipient] = useState("any");
  const [style, setStyle] = useState("any");
  const [budgetStr, setBudgetStr] = useState(String(initialBudgetEgp));
  const [noCap, setNoCap] = useState(false);
  const [budgetTouched, setBudgetTouched] = useState(false);
  const [sizeKnown, setSizeKnown] = useState<"unknown" | "known">("unknown");

  const budgetEgp = parseDecimalInput(budgetStr);
  // UX-036: invalid budget (abc / -1 / 0 / empty without explicit no-cap)
  // is an error, never an implicit unlimited budget.
  const budgetInvalid = !noCap && (budgetEgp === null || budgetEgp <= 0);
  const budgetMinor = !noCap && !budgetInvalid && budgetEgp !== null ? Math.round(budgetEgp * 100) : null;
  const goToStep = (next: number) => {
    if (next === 4 && budgetInvalid) {
      setBudgetTouched(true);
      setStep(3);
      return;
    }
    setStep(next);
  };

  const results = useMemo(() => {
    const occCats = OCCASIONS.find(([k]) => k === occasion)?.[2] ?? [];
    const recCats = RECIPIENTS.find(([k]) => k === recipient)?.[2] ?? [];
    const styleTag = STYLES.find(([k]) => k === style)?.[2] ?? "";
    if (budgetInvalid) return [];
    return items
      .filter((i) => i.availabilityState === "in_stock" && i.priceMinor > 0)
      .filter((i) => budgetMinor === null || i.priceMinor <= budgetMinor)
      .filter((i) => sizeKnown === "known" || NO_SIZE_CATS.includes(i.categorySlug))
      .map((i) => ({
        item: i,
        score:
          (occCats.includes(i.categorySlug) ? 2 : 0) +
          (recCats.includes(i.categorySlug) ? 2 : 0) +
          (styleTag && i.styleTags.toLowerCase().includes(styleTag) ? 1 : 0),
      }))
      .sort((a, b) => b.score - a.score || b.item.priceMinor - a.item.priceMinor)
      .slice(0, 8)
      .map((x) => x.item);
  }, [items, occasion, recipient, style, budgetMinor, budgetInvalid, sizeKnown]);

  const pills = (
    label: string,
    options: Array<[string, string]>,
    value: string,
    set: (v: string) => void
  ) => (
    <div className="field mb-4">
      <span className="field-label">{label}</span>
      <div className="flex gap-2 flex-wrap" role="group" aria-label={label}>
        {options.map(([k, ar]) => (
          <button key={k} type="button" aria-pressed={value === k}
            className={`tab-pill ${value === k ? "active" : ""}`} onClick={() => set(k)}>
            {isAr ? ar : k}
          </button>
        ))}
      </div>
    </div>
  );

  const steps = isAr
    ? ["المناسبة", "المتلقي والستايل", "الميزانية والمقاس", "الاقتراحات"]
    : ["Occasion", "Recipient & style", "Budget & size", "Suggestions"];

  return (
    <div>
      <ol className="flex gap-2 flex-wrap mb-6" aria-label={isAr ? "خطوات مساعد الهدية" : "Gift finder steps"} style={{ listStyle: "none", padding: 0 }}>
        {steps.map((s, i) => (
          <li key={s}>
            <button type="button" className={`tab-pill ${step === i + 1 ? "active" : ""}`}
              aria-current={step === i + 1 ? "step" : undefined} onClick={() => goToStep(i + 1)}>
              {i + 1}. {s}
            </button>
          </li>
        ))}
      </ol>

      <div className="panel mb-6">
        {step === 1 && pills(isAr ? "المناسبة إيه؟" : "Occasion", OCCASIONS.map(([k, ar]) => [k, ar] as [string, string]), occasion, setOccasion)}
        {step === 2 && (
          <>
            {pills(isAr ? "الهدية لمين؟" : "Recipient", RECIPIENTS.map(([k, ar]) => [k, ar] as [string, string]), recipient, setRecipient)}
            {pills(isAr ? "الستايل الأقرب؟" : "Style", STYLES.map(([k, ar]) => [k, ar] as [string, string]), style, setStyle)}
          </>
        )}
        {step === 3 && (
          <>
            <div className="field mb-4">
              <label className="field-label" htmlFor="gift-budget">{isAr ? "ميزانيتك كام؟ (ج.م، شامل المصنعية)" : "Budget (EGP, incl. workmanship)"}</label>
              <input id="gift-budget" className="input tabular" inputMode="decimal" value={budgetStr} disabled={noCap}
                aria-invalid={budgetTouched && budgetInvalid}
                aria-describedby={budgetTouched && budgetInvalid ? "gift-budget-error" : undefined}
                onChange={(e) => { setBudgetStr(e.target.value); setBudgetTouched(true); }} />
              {budgetTouched && budgetInvalid && (
                <p id="gift-budget-error" className="field-error" role="alert">
                  {isAr ? "اكتبي ميزانية صحيحة أكبر من صفر، أو اختاري «بدون سقف» صراحة." : "Enter a valid positive budget, or explicitly choose “No budget limit.”"}
                </p>
              )}
              <label className="flex gap-2 items-center mt-2 text-sm">
                <input type="checkbox" checked={noCap} onChange={(e) => setNoCap(e.target.checked)} />
                <span>{isAr ? "بدون سقف ميزانية" : "No budget limit"}</span>
              </label>
              <div className="flex gap-2 flex-wrap mt-2">
                {[15000, 25000, 40000, 75000].map((b) => (
                  <button key={b} type="button" className={`tab-pill ${!noCap && budgetEgp === b ? "active" : ""}`} onClick={() => { setNoCap(false); setBudgetStr(String(b)); }}>
                    {isAr ? `أقل من ${b.toLocaleString("en-US")} ج.م` : `Under ${b.toLocaleString("en-US")} EGP`}
                  </button>
                ))}
              </div>
            </div>
            {pills(isAr ? "تعرف المقاس؟" : "Size known?",
              [["unknown", "لا أعرف المقاس"], ["known", "أعرف المقاس"]],
              sizeKnown, (v) => setSizeKnown(v as "unknown" | "known"))}
            {sizeKnown === "unknown" && (
              <p className="text-xs text-muted">{isAr ? "هنقترح بس قطعًا لا تحتاج مقاسًا ولا طولًا: دلايات وحلقان وجنيهات وسبائك. الأساور والسلاسل ليها طول ثابت (مثل 18 سم) فمش هنقول إنها تناسب أي مقاس." : "Only pieces needing no size or length: pendants, earrings, coins and bars. Bracelets and necklaces have a fixed length, so we never claim they fit everyone."}</p>
            )}
          </>
        )}
        {step === 4 && (
          <p className="text-sm text-secondary" role="status">
            {isAr
              ? `${results.length} اقتراح متاح فعلًا ضمن اختياراتك. التغليف اختياري ويُختار عند إتمام الطلب، وسعره يظهر بوضوح قبل الدفع إن كان متاحًا.`
              : `${results.length} actually available suggestions. Gift wrap is optional at checkout; its price shows before payment if available.`}
          </p>
        )}
        <div className="flex gap-2 mt-4">
          {step > 1 && <button type="button" className="btn btn-outline btn-sm" onClick={() => setStep(step - 1)}>{isAr ? "السابق" : "Back"}</button>}
          {step < 4 && <button type="button" className="btn btn-dark btn-sm" style={{ minHeight: 44 }} onClick={() => goToStep(step + 1)}>{isAr ? "التالي" : "Next"}</button>}
        </div>
      </div>

      {step === 4 && (
        results.length === 0 ? (
          <div className="panel-ivory">
            <p className="text-sm text-secondary mb-3">{isAr ? "لا توجد هدية متاحة مطابقة الآن. غيّر شرطًا واحدًا باختيارك:" : "No matching available gift now. Change one condition:"}</p>
            <div className="flex gap-2 flex-wrap">
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setNoCap(true)}>{isAr ? "بدون سقف ميزانية" : "No budget cap"}</button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setStep(3)}>{isAr ? "عدّل الميزانية/المقاس" : "Edit budget/size"}</button>
            </div>
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 16 }}>
            {results.map((item) => (
              <article key={item.id} className="panel flex-col gap-2">
                <div className="flex gap-2 flex-wrap">
                  <span className="badge badge-gold">{item.karat}K • {formatGrams(item.billableMicroGrams, locale)}</span>
                  {sizeKnown === "unknown" && NO_SIZE_CATS.includes(item.categorySlug) && (
                    <span className="badge badge-emerald">{isAr ? "لا تحتاج مقاسًا ولا طولًا" : "No size or length needed"}</span>
                  )}
                  {!NO_SIZE_CATS.includes(item.categorySlug) && (
                    <span className="badge badge-neutral">{isAr ? "ليها مقاس/طول — اتأكدي من المناسبة في صفحة القطعة" : "Has a size/length — check fit on the piece page"}</span>
                  )}
                </div>
                <h3 style={{ fontSize: "1.05rem", margin: 0 }}>{isAr ? item.nameAr : item.nameEn}</h3>
                <bdi className="tabular font-bold">{formatMoney(item.priceMinor, locale, item.currency)}</bdi>
                <div className="flex gap-2 flex-wrap">
                  <Link href={`${base}/products/${item.slug}`} className="btn btn-dark btn-sm">{isAr ? "شوف القطعة" : "View"}</Link>
                  <Link href={`${base}/compare?add=${item.slug}`} className="btn btn-outline btn-sm">{isAr ? "قارن" : "Compare"}</Link>
                </div>
              </article>
            ))}
          </div>
        )
      )}
    </div>
  );
}
