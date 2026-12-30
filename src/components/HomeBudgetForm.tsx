"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { parseDecimalInput } from "@/lib/arabic";
import type { Locale, MarketCode } from "@/lib/format";
import { validateBudgetRange } from "@/lib/pricing";

export function HomeBudgetForm({ marketCode, locale }: { marketCode: MarketCode; locale: Locale }) {
  const isAr = locale === "ar";
  const router = useRouter();
  const [min, setMin] = useState("10000");
  const [max, setMax] = useState("30000");
  const [error, setError] = useState<{ field: "min" | "max"; message: string } | null>(null);
  const minRef = useRef<HTMLInputElement>(null);
  const maxRef = useRef<HTMLInputElement>(null);

  const go = (lo: string, hi: string) => {
    router.push(`/${marketCode}/${locale}/shop?minPrice=${encodeURIComponent(lo)}&maxPrice=${encodeURIComponent(hi)}`);
  };

  const submit = () => {
    // EG-005: never navigate with min > max or invalid values; explain
    // inline and move focus to the field that needs fixing.
    const result = validateBudgetRange(parseDecimalInput(min), parseDecimalInput(max));
    if (!result.ok) {
      const message =
        result.error === "min_above_max"
          ? isAr
            ? "الحد الأدنى أكبر من الحد الأقصى. عدّلي الرقمين بحيث يكون «من» أقل من «إلى» أو مساويًا له."
            : "The minimum is above the maximum. Make “Min” less than or equal to “Max”."
          : result.error === "negative"
            ? isAr
              ? "الميزانية لا يمكن أن تكون سالبة."
              : "Budget cannot be negative."
            : isAr
              ? "اكتبي رقمًا صحيحًا للميزانية."
              : "Enter a valid budget number.";
      setError({ field: result.errorField ?? "max", message });
      (result.errorField === "min" ? minRef : maxRef).current?.focus();
      return;
    }
    setError(null);
    go(String(result.minEgp), String(result.maxEgp));
  };

  return (
    <div>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex flex-wrap items-center gap-3 mb-4"
        style={{ maxWidth: 680 }}
      >
        <div className="field" style={{ flex: 1, minWidth: 150 }}>
          <label className="field-label" htmlFor="home-min-budget">{isAr ? "من (ج.م)" : "Min (EGP)"}</label>
          <input
            ref={minRef}
            id="home-min-budget"
            type="text"
            inputMode="numeric"
            className="input tabular"
            value={min}
            onChange={(e) => { setMin(e.target.value); setError(null); }}
            aria-invalid={error?.field === "min"}
            aria-describedby={error ? "home-budget-error" : undefined}
          />
        </div>
        <div className="field" style={{ flex: 1, minWidth: 150 }}>
          <label className="field-label" htmlFor="home-max-budget">{isAr ? "إلى (ج.م)" : "Max (EGP)"}</label>
          <input
            ref={maxRef}
            id="home-max-budget"
            type="text"
            inputMode="numeric"
            className="input tabular"
            value={max}
            onChange={(e) => { setMax(e.target.value); setError(null); }}
            aria-invalid={error?.field === "max"}
            aria-describedby={error ? "home-budget-error" : undefined}
          />
        </div>
        <button type="submit" className="btn btn-dark" style={{ alignSelf: "flex-end" }}>
          <Search size={16} />
          {isAr ? "اعرض القطع المتاحة" : "Show Matching Pieces"}
        </button>
        {error && (
          <p id="home-budget-error" className="field-error" role="alert" style={{ flexBasis: "100%" }}>
            {error.message}
          </p>
        )}
      </form>
      <div className="tab-pills">
        {[
          { lo: "0", hi: "15000", ar: "أقل من 15,000 ج.م", en: "Under 15,000 EGP" },
          { lo: "15000", hi: "30000", ar: "15,000 – 30,000 ج.م", en: "15k – 30k EGP" },
          { lo: "30000", hi: "60000", ar: "30,000 – 60,000 ج.م", en: "30k – 60k EGP" },
          { lo: "60000", hi: "120000", ar: "60,000 – 120,000 ج.م", en: "60k – 120k EGP" },
        ].map((p) => (
          <button key={p.hi} type="button" className="tab-pill" onClick={() => go(p.lo, p.hi)}>
            {isAr ? p.ar : p.en}
          </button>
        ))}
      </div>
    </div>
  );
}
