"use client";

import React, { useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { SlidersHorizontal, X, Search } from "lucide-react";
import { ProductCard } from "./ProductCard";
import type { CatalogItemView } from "@/lib/store-service";
import type { ParsedSearchQuery } from "@/lib/arabic";
import type { Locale, MarketCode } from "@/lib/format";

interface CatOption {
  slug: string;
  name_ar: string;
  name_en: string;
  product_count: number;
}

export function CatalogClient({
  items,
  total,
  page,
  totalPages,
  categories,
  parsedQuery,
  initialFilters,
  marketCode,
  locale,
  headingAr,
  headingEn,
  subAr,
  subEn,
}: {
  items: CatalogItemView[];
  total: number;
  page: number;
  totalPages: number;
  categories: CatOption[];
  parsedQuery?: ParsedSearchQuery | null;
  initialFilters: {
    q?: string;
    category?: string;
    karat?: string;
    color?: string;
    minPrice?: string;
    maxPrice?: string;
    availability?: string;
    sort?: string;
  };
  marketCode: MarketCode;
  locale: Locale;
  headingAr: string;
  headingEn: string;
  subAr?: string;
  subEn?: string;
}) {
  const isAr = locale === "ar";
  const router = useRouter();
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchInput, setSearchInput] = useState(initialFilters.q ?? "");

  const applyFilter = (updates: Record<string, string | undefined>) => {
    const sp = new URLSearchParams();
    const merged: Record<string, string | undefined> = {
      ...initialFilters,
      page: "1",
      ...updates,
    };
    Object.entries(merged).forEach(([k, v]) => {
      if (v && v !== "all") sp.set(k, v);
    });
    const qs = sp.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  };

  const resetAll = () => router.push(pathname);

  const renderFilterControls = () => (
    <div className="flex-col gap-4">
      <div className="field">
        <label className="field-label">{isAr ? "الفئة" : "Category"}</label>
        <select
          className="select"
          value={initialFilters.category ?? "all"}
          onChange={(e) => applyFilter({ category: e.target.value })}
        >
          <option value="all">{isAr ? "كل الأقسام" : "All Categories"}</option>
          {categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {isAr ? `${c.name_ar} (${c.product_count})` : `${c.name_en} (${c.product_count})`}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label className="field-label">{isAr ? "العيار" : "Karat"}</label>
        <div className="tab-pills">
          {["all", "24", "21", "18", "14"].map((k) => (
            <button
              key={k}
              type="button"
              className={`tab-pill ${(initialFilters.karat ?? "all") === k ? "active" : ""}`}
              onClick={() => applyFilter({ karat: k })}
            >
              {k === "all" ? (isAr ? "الكل" : "All") : `${k}K`}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <label className="field-label">{isAr ? "لون الذهب" : "Gold Color"}</label>
        <select
          className="select"
          value={initialFilters.color ?? "all"}
          onChange={(e) => applyFilter({ color: e.target.value })}
        >
          <option value="all">{isAr ? "كل الألوان" : "All Colors"}</option>
          <option value="yellow">{isAr ? "ذهب أصفر" : "Yellow Gold"}</option>
          <option value="white">{isAr ? "ذهب أبيض" : "White Gold"}</option>
          <option value="rose">{isAr ? "ذهب وردي" : "Rose Gold"}</option>
        </select>
      </div>

      <div className="field">
        <label className="field-label">{isAr ? "الميزانية (ج.م)" : "Price Range (EGP)"}</label>
        <div className="flex gap-2">
          <input
            type="number"
            className="input tabular"
            placeholder={isAr ? "من" : "Min"}
            defaultValue={initialFilters.minPrice ?? ""}
            onBlur={(e) => applyFilter({ minPrice: e.target.value || undefined })}
          />
          <input
            type="number"
            className="input tabular"
            placeholder={isAr ? "إلى" : "Max"}
            defaultValue={initialFilters.maxPrice ?? ""}
            onBlur={(e) => applyFilter({ maxPrice: e.target.value || undefined })}
          />
        </div>
      </div>

      <div className="field">
        <label className="field-label">{isAr ? "التوفر" : "Availability"}</label>
        <select
          className="select"
          value={initialFilters.availability ?? "all"}
          onChange={(e) => applyFilter({ availability: e.target.value })}
        >
          <option value="all">{isAr ? "الكل" : "All"}</option>
          <option value="in_stock">{isAr ? "متاح الآن بالسيوف" : "In stock now"}</option>
          <option value="mto">{isAr ? "تصنيع حسب الطلب" : "Made to order"}</option>
        </select>
      </div>

      <button type="button" className="btn btn-outline btn-sm" onClick={resetAll}>
        {isAr ? "مسح كل الفلاتر" : "Clear all filters"}
      </button>
    </div>
  );

  return (
    <div className="container section-tight">
      <div className="section-header" style={{ marginBottom: 20 }}>
        <div>
          <h1 className="section-title">{isAr ? headingAr : headingEn}</h1>
          {(subAr || subEn) && (
            <p className="section-subtitle text-sm">{isAr ? subAr : subEn}</p>
          )}
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-sm text-muted tabular">
            {isAr ? `${total} قطعة` : `${total} pieces`}
          </span>
          <select
            aria-label={isAr ? "ترتيب النتائج" : "Sort results"}
            className="select"
            style={{ width: "auto", minHeight: 38 }}
            value={initialFilters.sort ?? "relevance"}
            onChange={(e) => applyFilter({ sort: e.target.value })}
          >
            <option value="relevance">{isAr ? "الأكثر صلة" : "Relevance"}</option>
            <option value="newest">{isAr ? "الأحدث" : "Newest"}</option>
            <option value="price_asc">{isAr ? "السعر: من الأقل" : "Price: Low to High"}</option>
            <option value="price_desc">{isAr ? "السعر: من الأعلى" : "Price: High to Low"}</option>
            <option value="weight_desc">{isAr ? "الوزن: من الأعلى" : "Weight: High to Low"}</option>
            <option value="workmanship_asc">{isAr ? "المصنعية: من الأقل" : "Lowest Workmanship"}</option>
          </select>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setDrawerOpen(true)}
          >
            <SlidersHorizontal size={15} />
            {isAr ? "تصفية" : "Filters"}
          </button>
        </div>
      </div>

      {/* Inline smart search bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          applyFilter({ q: searchInput.trim() || undefined });
        }}
        className="flex gap-2 mb-4"
        style={{ maxWidth: 620 }}
      >
        <input
          type="search"
          className="input"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder={
            isAr
              ? "جرّبي: دبله ٢١ • خاتم ٢١ مقاس ١٧ تحت ٣٠ ألف في السيوف • EG-RNG-001"
              : "Try: 21k ring size 17 under 30k • band 21 • EG-RNG-001"
          }
        />
        <button type="submit" className="btn btn-dark">
          <Search size={16} />
          {isAr ? "بحث" : "Search"}
        </button>
      </form>

      {/* Removable Smart Parsed Filter Chips */}
      {parsedQuery && parsedQuery.chips.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap mb-4" aria-label={isAr ? "فلاتر مفهومة من البحث" : "Parsed search filters"}>
          <span className="text-xs text-muted">{isAr ? "تم فهم البحث كـ:" : "Understood as:"}</span>
          {parsedQuery.chips.map((ch) => (
            <span key={ch.key + ch.value} className="badge badge-gold">
              {isAr ? ch.labelAr : ch.labelEn}
            </span>
          ))}
          <button type="button" className="btn-link text-xs" onClick={resetAll}>
            {isAr ? "إزالة البحث" : "Clear"}
          </button>
        </div>
      )}

      {/* Ambiguous Number Disambiguation (Section 06) */}
      {parsedQuery?.ambiguousNumber && (
        <div className="callout callout-warning mb-4">
          <div>
            <strong>
              {isAr
                ? `هل تقصدين بالرقم «${parsedQuery.ambiguousNumber.value}» مقاس الخاتم أم الوزن بالجرام؟`
                : `Did you mean "${parsedQuery.ambiguousNumber.value}" as ring size or weight in grams?`}
            </strong>
            <div className="flex gap-2 mt-2">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => applyFilter({ q: `${parsedQuery.raw.replace(String(parsedQuery.ambiguousNumber!.value), "")} مقاس ${parsedQuery.ambiguousNumber!.value}` })}
              >
                {isAr ? `مقاس ${parsedQuery.ambiguousNumber.value}` : `Size ${parsedQuery.ambiguousNumber.value}`}
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => applyFilter({ q: `${parsedQuery.raw.replace(String(parsedQuery.ambiguousNumber!.value), "")} وزن ${parsedQuery.ambiguousNumber!.value} جم` })}
              >
                {isAr ? `وزن ${parsedQuery.ambiguousNumber.value} جم` : `Weight ${parsedQuery.ambiguousNumber.value}g`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main layout: Sidebar desktop + Product Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "240px 1fr", gap: 28, alignItems: "start" }} className="catalog-layout">
        <aside className="panel desktop-only" style={{ position: "sticky", top: 140 }}>
          <h3 style={{ fontSize: "1.05rem", marginBottom: 14 }}>{isAr ? "تصفية النتائج" : "Refine"}</h3>
          {renderFilterControls()}
        </aside>

        <div>
          {items.length === 0 ? (
            <div className="panel text-center" style={{ padding: "48px 24px", textAlign: "center" }}>
              <h3 className="mb-2">{isAr ? "لا توجد قطع مطابقة لكل الشروط الحالية" : "No exact matches for your filters"}</h3>
              <p className="text-secondary text-sm mb-4">
                {isAr
                  ? "لا نتجاوز سقف الميزانية أو شروط المقاس تلقائيًا. جرّبي توسيع شرط واحد أو مسح الفلاتر."
                  : "We never silently exceed your budget ceiling. Try loosening one filter or clearing all."}
              </p>
              <button type="button" className="btn btn-dark" onClick={resetAll}>
                {isAr ? "عرض كل المنتجات المتاحة" : "Show all products"}
              </button>
            </div>
          ) : (
            <div className="product-grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))" }}>
              {items.map((item) => (
                <ProductCard key={item.id} item={item} marketCode={marketCode} locale={locale} />
              ))}
            </div>
          )}

          {/* Shareable Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-6 flex-wrap gap-3">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={page <= 1}
                onClick={() => applyFilter({ page: String(page - 1) })}
              >
                {isAr ? "السابق" : "Previous"}
              </button>
              <span className="text-sm text-secondary tabular">
                {isAr ? `صفحة ${page} من ${totalPages}` : `Page ${page} of ${totalPages}`}
              </span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={page >= totalPages}
                onClick={() => applyFilter({ page: String(page + 1) })}
              >
                {isAr ? "التالي" : "Next"}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Filter Drawer */}
      {drawerOpen && (
        <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)}>
          <div className="drawer-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="flex items-center justify-between">
              <h3 style={{ margin: 0 }}>{isAr ? "تصفية الكتالوج" : "Filter Catalog"}</h3>
              <button type="button" className="icon-action" onClick={() => setDrawerOpen(false)} aria-label="Close">
                <X size={20} color="#27211B" />
              </button>
            </div>
            {renderFilterControls()}
            <button type="button" className="btn btn-primary w-full mt-4" onClick={() => setDrawerOpen(false)}>
              {isAr ? `عرض ${total} قطعة` : `Show ${total} pieces`}
            </button>
          </div>
        </div>
      )}

      <style>{`
        @media (max-width: 960px) {
          .catalog-layout { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </div>
  );
}
