"use client";

import React, { useState } from "react";
import { ProductCard } from "./ProductCard";
import type { CatalogItemView } from "@/lib/store-service";
import type { Locale, MarketCode } from "@/lib/format";

export function HomeFeaturedTabs({
  allItems,
  marketCode,
  locale,
}: {
  allItems: CatalogItemView[];
  marketCode: MarketCode;
  locale: Locale;
}) {
  const isAr = locale === "ar";
  const [karat, setKarat] = useState<"all" | 21 | 18 | 24>("all");

  const filtered =
    karat === "all"
      ? allItems.slice(0, 8)
      : allItems.filter((i) => i.karat === karat).slice(0, 8);

  const tabs: Array<{ v: "all" | 21 | 18 | 24; label: string }> = [
    { v: "all", label: isAr ? "الكل" : "All" },
    { v: 21, label: isAr ? "عيار 21" : "21K" },
    { v: 18, label: isAr ? "عيار 18" : "18K" },
    { v: 24, label: isAr ? "عيار 24" : "24K" },
  ];

  return (
    <div>
      <div className="tab-pills mb-6" role="tablist" aria-label={isAr ? "تصفية حسب العيار" : "Filter by karat"}>
        {tabs.map((t) => (
          <button
            key={String(t.v)}
            role="tab"
            aria-selected={karat === t.v}
            type="button"
            className={`tab-pill ${karat === t.v ? "active" : ""}`}
            onClick={() => setKarat(t.v)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="product-grid">
        {filtered.map((item) => (
          <ProductCard key={item.id} item={item} marketCode={marketCode} locale={locale} />
        ))}
      </div>
    </div>
  );
}
