"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import type { Locale, MarketCode } from "@/lib/format";

export function HomeBudgetForm({ marketCode, locale }: { marketCode: MarketCode; locale: Locale }) {
  const isAr = locale === "ar";
  const router = useRouter();
  const [min, setMin] = useState("10000");
  const [max, setMax] = useState("30000");

  const go = (lo: string, hi: string) => {
    router.push(`/${marketCode}/${locale}/shop?minPrice=${encodeURIComponent(lo)}&maxPrice=${encodeURIComponent(hi)}`);
  };

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          go(min, max);
        }}
        className="flex flex-wrap items-center gap-3 mb-4"
        style={{ maxWidth: 680 }}
      >
        <div className="field" style={{ flex: 1, minWidth: 150 }}>
          <label className="field-label" htmlFor="home-min-budget">{isAr ? "من (ج.م)" : "Min (EGP)"}</label>
          <input
            id="home-min-budget"
            type="number"
            className="input tabular"
            value={min}
            onChange={(e) => setMin(e.target.value)}
            min={0}
            step={500}
          />
        </div>
        <div className="field" style={{ flex: 1, minWidth: 150 }}>
          <label className="field-label" htmlFor="home-max-budget">{isAr ? "إلى (ج.م)" : "Max (EGP)"}</label>
          <input
            id="home-max-budget"
            type="number"
            className="input tabular"
            value={max}
            onChange={(e) => setMax(e.target.value)}
            min={1000}
            step={500}
          />
        </div>
        <button type="submit" className="btn btn-dark" style={{ alignSelf: "flex-end" }}>
          <Search size={16} />
          {isAr ? "اعرض القطع المتاحة" : "Show Matching Pieces"}
        </button>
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
