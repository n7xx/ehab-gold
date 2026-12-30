"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { SlidersHorizontal, X, Search } from "lucide-react";
import { ProductCard, arabicDesignCount } from "./ProductCard";
import type { CatalogItemView } from "@/lib/store-service";
import type { ParsedSearchQuery } from "@/lib/arabic";
import type { Locale, MarketCode } from "@/lib/format";

interface CatOption {
  slug: string;
  name_ar: string;
  name_en: string;
  product_count: number;
}

const BULLION_SLUGS = ["bars", "coins"];
const SIZE_CATS = ["rings", "bands"];
const WEIGHT_CATS = ["necklaces", "bracelets", "bangles", "anklets", "pendants", "earrings"];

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
  const [priceError, setPriceError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const drawerCloseRef = useRef<HTMLButtonElement>(null);
  const filterToggleRef = useRef<HTMLButtonElement>(null);

  const activeCategory = initialFilters.category;
  const isCategoryRoute = /\/(jewelry|bullion)\/[^/]+$/.test(pathname);
  const base = `/${marketCode}/${locale}`;

  useEffect(() => {
    if (!drawerOpen) return;
    drawerCloseRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDrawerOpen(false);
        filterToggleRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  const applyFilter = (updates: Record<string, string | undefined>) => {
    const sp = new URLSearchParams();
    const merged: Record<string, string | undefined> = {
      ...initialFilters,
      page: "1",
      ...updates,
    };
    // Route category is authoritative on /jewelry/* and /bullion/* pages.
    if (isCategoryRoute) delete merged.category;
    Object.entries(merged).forEach(([k, v]) => {
      if (v && v !== "all") sp.set(k, v);
    });
    const qs = sp.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  };

  /** EG-075: switching piece type drops only the filters that no longer apply. */
  const navigateCategory = (slug: string) => {
    const toBullion = BULLION_SLUGS.includes(slug);
    const fromBullion = activeCategory ? BULLION_SLUGS.includes(activeCategory) : false;
    const sizeToWeight =
      (activeCategory && SIZE_CATS.includes(activeCategory) && WEIGHT_CATS.includes(slug)) ||
      (activeCategory && WEIGHT_CATS.includes(activeCategory) && SIZE_CATS.includes(slug));
    const dropped: string[] = [];
    const keep: Record<string, string | undefined> = { ...initialFilters, page: "1" };
    delete keep.category;
    if (toBullion && keep.color) { delete keep.color; dropped.push(isAr ? "لون الذهب" : "gold color"); }
    if ((toBullion !== fromBullion || sizeToWeight) && keep.q) {
      delete keep.q;
      dropped.push(isAr ? "بحث المقاس/الوزن" : "size/weight search");
    }
    if (dropped.length) {
      setNotice(
        isAr
          ? `أزلنا فلتر ${dropped.join(" و")} لأنه لا ينطبق على هذا النوع.`
          : `Removed the ${dropped.join(" and ")} filter; it does not apply to this type.`
      );
    } else {
      setNotice(null);
    }
    const sp = new URLSearchParams();
    Object.entries(keep).forEach(([k, v]) => { if (v && v !== "all") sp.set(k, v); });
    const target =
      slug === "all" ? `${base}/shop` : `${base}/${toBullion ? "bullion" : "jewelry"}/${slug}`;
    const qs = sp.toString();
    router.push(qs ? `${target}?${qs}` : target);
  };

  const resetAll = () => {
    setNotice(null);
    router.push(pathname);
  };

  const applyPrice = (which: "minPrice" | "maxPrice", raw: string) => {
    const value = raw.trim();
    const min = which === "minPrice" ? value : initialFilters.minPrice ?? "";
    const max = which === "maxPrice" ? value : initialFilters.maxPrice ?? "";
    const minN = min ? Number(min) : null;
    const maxN = max ? Number(max) : null;
    if (
      (minN !== null && (!Number.isFinite(minN) || minN < 0)) ||
      (maxN !== null && (!Number.isFinite(maxN) || maxN < 0)) ||
      (minN !== null && maxN !== null && minN > maxN)
    ) {
      setPriceError(
        isAr
          ? "الحد الأدنى لازم يكون أقل من أو يساوي الحد الأقصى."
          : "Minimum must be less than or equal to maximum."
      );
      return;
    }
    setPriceError(null);
    applyFilter({ [which]: value || undefined });
  };

  /* Dynamic facet values derived from the pieces actually on screen. */
  const weightFacets = useMemo(() => {
    const buckets = new Map<number, number>();
    for (const it of items) {
      const grams = it.billableMicroGrams / 1000;
      const bucket = Math.round(grams * 2) / 2;
      buckets.set(bucket, (buckets.get(bucket) ?? 0) + 1);
    }
    return [...buckets.entries()]
      .sort((a, b) => a[0] - b[0])
      .slice(0, 8)
      .map(([grams, count]) => ({ grams, count }));
  }, [items]);

  const parsedSize = parsedQuery?.size;
  const parsedWeight = parsedQuery?.weightGrams;

  const renderDynamicFacet = () => {
    if (!activeCategory) {
      const stocked = categories.filter((c) => c.product_count > 0);
      if (!stocked.length) return null;
      return (
        <div className="field catalog-filter-field catalog-dynamic">
          <span className="field-label">{isAr ? "تصفح حسب القطعة" : "Shop by piece"}</span>
          <div className="facet-pills">
            {stocked.map((c) => (
              <button key={c.slug} type="button" className="facet-pill" onClick={() => navigateCategory(c.slug)}>
                {isAr ? c.name_ar : c.name_en}{" "}
                <span className="facet-count tabular">({c.product_count})</span>
              </button>
            ))}
          </div>
        </div>
      );
    }
    if (SIZE_CATS.includes(activeCategory)) {
      return (
        <div className="field catalog-filter-field catalog-dynamic">
          <span className="field-label">{isAr ? "المقاس" : "Ring size"}</span>
          <div className="facet-pills" role="group" aria-label={isAr ? "فلتر المقاس" : "Size filter"}>
            {[15, 16, 17, 18, 19, 20].map((size) => (
              <button
                key={size}
                type="button"
                className="facet-pill tabular"
                aria-pressed={parsedSize === size}
                onClick={() =>
                  applyFilter({ q: parsedSize === size ? undefined : `مقاس ${size}` })
                }
              >
                {size}
              </button>
            ))}
          </div>
          <p className="catalog-dynamic-note">
            {isAr
              ? "يظهر فقط ما يتوفر فعلًا بهذا المقاس. لا نستبدل مقاسًا غير متاح بآخر."
              : "Only pieces actually available in this size. No silent substitution."}
          </p>
        </div>
      );
    }
    if (WEIGHT_CATS.includes(activeCategory) || BULLION_SLUGS.includes(activeCategory)) {
      if (!weightFacets.length) return null;
      const bullion = BULLION_SLUGS.includes(activeCategory);
      return (
        <div className="field catalog-filter-field catalog-dynamic">
          <span className="field-label">
            {bullion ? (isAr ? "وزن السبيكة/الجنيه" : "Bar / coin weight") : isAr ? "حول وزن" : "Around weight"}
          </span>
          <div className="facet-pills" role="group" aria-label={isAr ? "فلتر الوزن" : "Weight filter"}>
            {weightFacets.map(({ grams, count }) => (
              <button
                key={grams}
                type="button"
                className="facet-pill tabular"
                aria-pressed={parsedWeight === grams}
                onClick={() =>
                  applyFilter({ q: parsedWeight === grams ? undefined : `وزن ${grams} جم` })
                }
              >
                {grams} {isAr ? "جم" : "g"} <span className="facet-count">({count})</span>
              </button>
            ))}
          </div>
          <p className="catalog-dynamic-note">
            {bullion
              ? isAr
                ? "العدد من القطع المعروضة الآن. «سعر شامل» يعني أن المصنعية داخل السعر ولا تُضاف مرة أخرى، وتكلفة الجرام الشاملة ظاهرة في صفحة القطعة."
                : "Counts from pieces on screen. “All-in” means workmanship is inside the price; per-gram cost is on the piece page."
              : isAr
                ? "العدد من القطع المعروضة الآن، والفلتر يقبل هامشًا بسيطًا حول الوزن."
                : "Counts from pieces on screen; the filter allows a small margin around the weight."}
          </p>
        </div>
      );
    }
    if (activeCategory === "sets") {
      return (
        <div className="field catalog-filter-field catalog-dynamic">
          <span className="field-label">{isAr ? "الأطقم والشبكات" : "Sets & shabka"}</span>
          <p className="catalog-dynamic-note" style={{ marginTop: 0 }}>
            {isAr
              ? "الطقم الكامل يُباع كوحدة واحدة. لتكوين شبكة قطعة بقطعة حسب ميزانيتك جرّبي منشئ الشبكة."
              : "Full sets sell as one unit. To compose a shabka piece by piece, try the bridal builder."}
          </p>
        </div>
      );
    }
    return null;
  };

  const renderFilterControls = (idPrefix: string) => (
    <div className="catalog-filter-controls">
      <div className="field catalog-filter-field">
        <label className="field-label" htmlFor={`${idPrefix}-category`}>{isAr ? "الفئة" : "Category"}</label>
        <select
          id={`${idPrefix}-category`}
          className="select"
          value={activeCategory ?? "all"}
          onChange={(e) => navigateCategory(e.target.value)}
        >
          <option value="all">{isAr ? "كل الأقسام" : "All Categories"}</option>
          {categories
            .filter((c) => c.product_count > 0)
            .map((c) => (
              <option key={c.slug} value={c.slug}>
                {isAr ? `${c.name_ar} (${c.product_count})` : `${c.name_en} (${c.product_count})`}
              </option>
            ))}
        </select>
      </div>

      {renderDynamicFacet()}

      <div className="field catalog-filter-field">
        <span className="field-label" id={`${idPrefix}-karat-label`}>{isAr ? "العيار" : "Karat"}</span>
        <div className="tab-pills" role="group" aria-labelledby={`${idPrefix}-karat-label`}>
          {["all", "24", "21", "18", "14"].map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={(initialFilters.karat ?? "all") === k}
              className={`tab-pill catalog-karat-pill ${(initialFilters.karat ?? "all") === k ? "active" : ""}`}
              onClick={() => applyFilter({ karat: k })}
            >
              {k === "all" ? (isAr ? "الكل" : "All") : `${k}K`}
            </button>
          ))}
        </div>
      </div>

      {!(activeCategory && BULLION_SLUGS.includes(activeCategory)) && (
        <div className="field catalog-filter-field">
          <label className="field-label" htmlFor={`${idPrefix}-color`}>{isAr ? "لون الذهب" : "Gold Color"}</label>
          <select
            id={`${idPrefix}-color`}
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
      )}

      <div className="field catalog-filter-field">
        <span className="field-label" id={`${idPrefix}-price-label`}>{isAr ? "الميزانية (ج.م)" : "Price Range (EGP)"}</span>
        <div className="catalog-price-range" role="group" aria-labelledby={`${idPrefix}-price-label`}>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            aria-label={isAr ? "أقل سعر" : "Minimum price"}
            aria-invalid={!!priceError}
            className="input tabular"
            placeholder={isAr ? "من" : "Min"}
            defaultValue={initialFilters.minPrice ?? ""}
            onBlur={(e) => applyPrice("minPrice", e.target.value)}
          />
          <input
            type="number"
            inputMode="numeric"
            min={0}
            aria-label={isAr ? "أعلى سعر" : "Maximum price"}
            aria-invalid={!!priceError}
            className="input tabular"
            placeholder={isAr ? "إلى" : "Max"}
            defaultValue={initialFilters.maxPrice ?? ""}
            onBlur={(e) => applyPrice("maxPrice", e.target.value)}
          />
        </div>
        {priceError && (
          <p className="field-error" role="alert">{priceError}</p>
        )}
      </div>

      <div className="field catalog-filter-field">
        <label className="field-label" htmlFor={`${idPrefix}-availability`}>{isAr ? "التوفر" : "Availability"}</label>
        <select
          id={`${idPrefix}-availability`}
          className="select"
          value={initialFilters.availability ?? "all"}
          onChange={(e) => applyFilter({ availability: e.target.value })}
        >
          <option value="all">{isAr ? "الكل" : "All"}</option>
          <option value="in_stock">{isAr ? "متاح الآن بالسيوف" : "In stock now"}</option>
          <option value="mto">{isAr ? "تصنيع حسب الطلب" : "Made to order"}</option>
        </select>
      </div>

      <button type="button" className="btn btn-outline btn-sm catalog-clear-filters" onClick={resetAll}>
        {isAr ? "مسح كل الفلاتر" : "Clear all filters"}
      </button>
    </div>
  );

  /* Removable active-filter chips (EG-027). */
  const categoryName = categories.find((c) => c.slug === activeCategory);
  const chips: Array<{ key: string; label: string; clear: () => void }> = [];
  if (activeCategory && !isCategoryRoute && categoryName) {
    chips.push({
      key: "category",
      label: isAr ? categoryName.name_ar : categoryName.name_en,
      clear: () => applyFilter({ category: undefined }),
    });
  }
  if (initialFilters.karat && initialFilters.karat !== "all") {
    chips.push({
      key: "karat",
      label: isAr ? `عيار ${initialFilters.karat}` : `${initialFilters.karat}K`,
      clear: () => applyFilter({ karat: undefined }),
    });
  }
  if (initialFilters.color && initialFilters.color !== "all") {
    const colorLabel =
      initialFilters.color === "white"
        ? isAr ? "ذهب أبيض" : "White gold"
        : initialFilters.color === "rose"
          ? isAr ? "ذهب وردي" : "Rose gold"
          : isAr ? "ذهب أصفر" : "Yellow gold";
    chips.push({ key: "color", label: colorLabel, clear: () => applyFilter({ color: undefined }) });
  }
  if (initialFilters.minPrice || initialFilters.maxPrice) {
    chips.push({
      key: "price",
      label: isAr
        ? `الميزانية ${initialFilters.minPrice ?? "…"} – ${initialFilters.maxPrice ?? "…"} ج.م`
        : `Budget ${initialFilters.minPrice ?? "…"} – ${initialFilters.maxPrice ?? "…"} EGP`,
      clear: () => applyFilter({ minPrice: undefined, maxPrice: undefined }),
    });
  }
  if (initialFilters.availability && initialFilters.availability !== "all") {
    chips.push({
      key: "availability",
      label:
        initialFilters.availability === "in_stock"
          ? isAr ? "متاح الآن بالسيوف" : "In stock now"
          : isAr ? "تصنيع حسب الطلب" : "Made to order",
      clear: () => applyFilter({ availability: undefined }),
    });
  }
  if (initialFilters.q) {
    chips.push({
      key: "q",
      label: isAr ? `بحث: ${initialFilters.q}` : `Search: ${initialFilters.q}`,
      clear: () => { setSearchInput(""); applyFilter({ q: undefined }); },
    });
  }

  return (
    <div className="container section-tight catalog-page">
      <div className="section-header catalog-head">
        <div>
          <h1 className="section-title">{isAr ? headingAr : headingEn}</h1>
          {(subAr || subEn) && (
            <p className="section-subtitle text-sm">{isAr ? subAr : subEn}</p>
          )}
        </div>
        <div className="catalog-toolbar">
          <span className="catalog-count tabular" aria-live="polite">
            {isAr ? arabicDesignCount(total) : `${total} pieces`}
          </span>
          <select
            aria-label={isAr ? "ترتيب النتائج" : "Sort results"}
            className="select catalog-sort"
            value={initialFilters.sort ?? "relevance"}
            onChange={(e) => applyFilter({ sort: e.target.value })}
          >
            <option value="relevance">{isAr ? "الأكثر صلة" : "Relevance"}</option>
            <option value="newest">{isAr ? "الأحدث" : "Newest"}</option>
            <option value="price_asc">{isAr ? "السعر: من الأقل" : "Price: Low to High"}</option>
            <option value="price_desc">{isAr ? "السعر: من الأعلى" : "Price: High to Low"}</option>
            <option value="weight_desc">{isAr ? "الوزن: من الأعلى" : "Weight: High to Low"}</option>
            <option value="weight_asc">{isAr ? "الوزن: من الأقل" : "Weight: Low to High"}</option>
            <option value="workmanship_asc">{isAr ? "المصنعية: من الأقل" : "Lowest Workmanship"}</option>
          </select>
          <button
            ref={filterToggleRef}
            type="button"
            className="btn btn-outline btn-sm catalog-filter-toggle"
            aria-haspopup="dialog"
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen(true)}
          >
            <SlidersHorizontal size={15} />
            {isAr ? "تصفية" : "Filters"}
            {chips.length > 0 && <span className="tabular">({chips.length})</span>}
          </button>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          applyFilter({ q: searchInput.trim() || undefined });
        }}
        className="catalog-search"
        role="search"
      >
        <input
          type="search"
          aria-label={isAr ? "بحث في الكتالوج" : "Search the catalog"}
          className="input catalog-search-input"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder={
            isAr
              ? "جرّبي: دبلة عيار ٢١ • خاتم مقاس ١٧ تحت ٣٠ ألف"
              : "Try: 21K ring size 17 under EGP 30,000"
          }
        />
        <button type="submit" className="btn btn-dark catalog-search-btn">
          <Search size={16} />
          {isAr ? "بحث" : "Search"}
        </button>
      </form>

      {notice && (
        <div className="callout callout-warning mb-4" role="status">
          {notice}
        </div>
      )}

      {chips.length > 0 && (
        <div className="catalog-chips" aria-label={isAr ? "الفلاتر النشطة" : "Active filters"}>
          <span className="catalog-chips-label">{isAr ? "الفلاتر النشطة:" : "Active filters:"}</span>
          {chips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              className="filter-chip"
              onClick={chip.clear}
              aria-label={isAr ? `إزالة فلتر ${chip.label}` : `Remove filter ${chip.label}`}
            >
              {chip.label}
              <X size={13} aria-hidden="true" />
            </button>
          ))}
          <button type="button" className="btn-link catalog-chip-clear" onClick={resetAll}>
            {isAr ? "مسح الكل" : "Clear all"}
          </button>
        </div>
      )}

      {parsedQuery && parsedQuery.chips.length > 0 && (
        <div className="catalog-chips" aria-label={isAr ? "فلاتر مفهومة من البحث" : "Parsed search filters"}>
          <span className="catalog-chips-label">{isAr ? "تم فهم البحث كـ:" : "Understood as:"}</span>
          {parsedQuery.chips.map((ch) => (
            <span key={ch.key + ch.value} className="badge badge-gold">
              {isAr ? ch.labelAr : ch.labelEn}
            </span>
          ))}
        </div>
      )}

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

      <div className="catalog-layout">
        <aside className="panel catalog-filters" aria-label={isAr ? "تصفية النتائج" : "Refine results"}>
          <h2 className="catalog-filters-title">{isAr ? "تصفية النتائج" : "Refine"}</h2>
          {renderFilterControls("sidebar")}
        </aside>

        <div>
          {items.length === 0 ? (
            <div className="panel catalog-empty">
              <h2 className="mb-2">{isAr ? "لا توجد قطع مطابقة لكل الشروط الحالية" : "No exact matches for your filters"}</h2>
              <p className="text-secondary text-sm mb-4">
                {isAr
                  ? "لا نتجاوز سقف الميزانية أو شروط المقاس تلقائيًا. جرّبي إزالة فلتر واحد من الأعلى أو مسح الفلاتر."
                  : "We never silently exceed your budget ceiling. Remove one filter above or clear all."}
              </p>
              <button type="button" className="btn btn-dark" onClick={resetAll}>
                {isAr ? "عرض كل المنتجات المتاحة" : "Show all products"}
              </button>
            </div>
          ) : (
            <div className="product-grid catalog-grid">
              {items.map((item) => (
                <ProductCard key={item.id} item={item} marketCode={marketCode} locale={locale} />
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <nav className="catalog-pagination" aria-label={isAr ? "صفحات النتائج" : "Result pages"}>
              <button
                type="button"
                className="btn btn-outline btn-sm catalog-page-btn"
                disabled={page <= 1}
                onClick={() => applyFilter({ page: String(page - 1) })}
              >
                {isAr ? "السابق" : "Previous"}
              </button>
              <span className="text-sm text-secondary tabular" aria-current="page">
                {isAr ? `صفحة ${page} من ${totalPages}` : `Page ${page} of ${totalPages}`}
              </span>
              <button
                type="button"
                className="btn btn-outline btn-sm catalog-page-btn"
                disabled={page >= totalPages}
                onClick={() => applyFilter({ page: String(page + 1) })}
              >
                {isAr ? "التالي" : "Next"}
              </button>
            </nav>
          )}
        </div>
      </div>

      {drawerOpen && (
        <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)}>
          <div
            className="drawer-panel catalog-drawer"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={isAr ? "تصفية الكتالوج" : "Filter Catalog"}
          >
            <div className="catalog-drawer-head">
              <h2 className="catalog-drawer-title">{isAr ? "تصفية الكتالوج" : "Filter Catalog"}</h2>
              <button
                ref={drawerCloseRef}
                type="button"
                className="catalog-drawer-close"
                onClick={() => { setDrawerOpen(false); filterToggleRef.current?.focus(); }}
                aria-label={isAr ? "إغلاق الفلاتر" : "Close filters"}
              >
                <X size={20} />
              </button>
            </div>
            {renderFilterControls("drawer")}
            <button type="button" className="btn btn-primary catalog-drawer-cta" onClick={() => setDrawerOpen(false)}>
              {isAr ? `عرض ${arabicDesignCount(total)}` : `Show ${total} pieces`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
