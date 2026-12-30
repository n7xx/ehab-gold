"use client";

import React, { useState } from "react";
import { ProductImage as Image } from "./ProductImage";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Heart,
  Scale,
  ShoppingBag,
  Calendar,
  MessageCircle,
  ZoomIn,
  CheckCircle2,
  Truck,
  Clock,
  AlertCircle,
  ChevronDown,
  ShieldCheck,
  Bell,
} from "lucide-react";
import { formatGrams, formatMarketTime, formatMoney, type Locale, type MarketCode } from "@/lib/format";
import { useStore } from "./StoreProvider";
import { ProductCard, cleanDisplayName, isIllustrativeImage } from "./ProductCard";
import type { CatalogItemView } from "@/lib/store-service";

export interface PdpVariant {
  id: string;
  sku: string;
  labelAr: string;
  labelEn: string;
  sizeValue: number | null;
  lengthCm: number | null;
  color: string;
  karat: number;
  grossMicroGrams: number;
  nonGoldMicroGrams: number;
  billableMicroGrams: number;
  rateSellPerGramMinor: number;
  metalMinor: number;
  workmanshipMinor: number;
  stonesMinor: number;
  priceMinor: number;
  effectivePerGramMinor: number;
  imageUrl: string;
  availabilityState: "in_stock" | "transfer" | "made_to_order" | "out_of_stock";
  unitId: string | null;
  unitCode: string | null;
  certificateCode: string | null;
  branchNameAr: string;
  branchNameEn: string;
  maxQty: number;
}

export function ProductDetailClient({
  data,
  marketCode,
  locale,
}: {
  data: {
    product: {
      id: string;
      slug: string;
      skuPrefix: string;
      categorySlug: string;
      nameAr: string;
      nameEn: string;
      descriptionAr: string;
      descriptionEn: string;
      karat: number;
      color: string;
      pieceCount: number;
      isStandardQty: boolean;
      isPairBands: boolean;
      isIndivisibleSet: boolean;
      isMadeToOrder: boolean;
      supplierAllInclusive: boolean;
      workmanshipType: string;
      workmanshipValue: number;
      stonesDescAr: string | null;
      stonesDescEn: string | null;
      dimensionsAr: string | null;
      dimensionsEn: string | null;
      claspAr: string | null;
      claspEn: string | null;
      packageContentsAr: string | null;
      packageContentsEn: string | null;
      imageUrl: string;
      gallery: string[];
    };
    variants: PdpVariant[];
    components: Array<{ component_unit_id: string; product_id: string; name_ar: string; name_en: string; slug: string }>;
    sameKaratAlts: CatalogItemView[];
    priceAlts: CatalogItemView[];
    rate: { id: string; status: string; recordedAt: string; sourceName: string };
    currency: "EGP";
  };
  marketCode: MarketCode;
  locale: Locale;
}) {
  const isAr = locale === "ar";
  const base = `/${marketCode}/${locale}`;
  const router = useRouter();
  const { refreshCart, isInWishlist, toggleWishlist, compareIds, toggleCompare, toast, openCart } = useStore();
  const { product, variants, components, sameKaratAlts, priceAlts, rate, currency } = data;

  const [selectedVarId, setSelectedVarId] = useState(variants[0]?.id ?? "");
  const activeVar = variants.find((v) => v.id === selectedVarId) ?? variants[0];
  const [activeImg, setActiveImg] = useState(activeVar?.imageUrl ?? product.imageUrl);
  const [zoomed, setZoomed] = useState(false);
  const [qty, setQty] = useState(1);
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [busy, setBusy] = useState(false);

  // Dual band independent sizing & engraving
  const [sizeHis, setSizeHis] = useState("20");
  const [sizeHer, setSizeHer] = useState("15");
  const [engraveHis, setEngraveHis] = useState("");
  const [engraveHer, setEngraveHer] = useState("");

  // Restock alert
  const [alertContact, setAlertContact] = useState("");
  const [alertDone, setAlertDone] = useState(false);

  if (!activeVar) return null;

  const saved = isInWishlist(product.id);
  const compared = compareIds.includes(product.id);

  const selectVariant = (v: PdpVariant) => {
    setSelectedVarId(v.id);
    if (v.imageUrl) setActiveImg(v.imageUrl);
    setQty(1);
  };

  const canBuy = activeVar.availabilityState === "in_stock" || activeVar.availabilityState === "made_to_order";
  const totalDisplayPrice = activeVar.priceMinor * qty;

  const handleAddToCart = async (goCheckout = false) => {
    if (!canBuy) return;
    setBusy(true);
    try {
      if (goCheckout) {
        // Independent "Buy Now" preserves existing cart items!
        const sp = new URLSearchParams({
          buyNow: product.id,
          variantId: activeVar.id,
          qty: String(qty),
          ...(activeVar.unitId ? { unitId: activeVar.unitId } : {}),
        });
        router.push(`${base}/checkout?${sp.toString()}`);
        return;
      }

      const res = await fetch("/api/v1/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          variantId: activeVar.id,
          unitId: activeVar.unitId,
          quantity: qty,
          options: product.isPairBands
            ? { sizeHis, sizeHer, engraveHis, engraveHer }
            : {},
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(isAr ? json.messageAr || "تعذرت الإضافة" : json.messageEn || "Could not add", "warning");
      } else {
        await refreshCart();
        openCart();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRestockAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!alertContact.trim()) return;
    const res = await fetch("/api/v1/alerts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "stock",
        contact: alertContact.trim(),
        productId: product.id,
        variantId: activeVar.id,
      }),
    });
    if (res.ok) {
      setAlertDone(true);
      toast(isAr ? "تم تسجيل طلب التنبيه عند التوفر" : "Restock alert registered", "success");
    }
  };

  const availBadge = (() => {
    if (activeVar.availabilityState === "in_stock") {
      return (
        <span className="badge badge-emerald">
          <CheckCircle2 size={13} />
          {isAr ? activeVar.branchNameAr : activeVar.branchNameEn}
        </span>
      );
    }
    if (activeVar.availabilityState === "transfer") {
      return (
        <span className="badge badge-amber">
          <Truck size={13} />
          {isAr ? activeVar.branchNameAr : activeVar.branchNameEn}
        </span>
      );
    }
    if (activeVar.availabilityState === "made_to_order") {
      return (
        <span className="badge badge-gold">
          <Clock size={13} />
          {isAr ? activeVar.branchNameAr : activeVar.branchNameEn}
        </span>
      );
    }
    return (
      <span className="badge badge-burgundy">
        <AlertCircle size={13} />
        {isAr ? "نفدت مؤقتًا" : "Out of Stock"}
      </span>
    );
  })();

  const categoryLabels: Record<string, [string, string]> = {
    rings: ["خواتم", "Rings"], bands: ["دبل ومحابس", "Wedding Bands"],
    necklaces: ["سلاسل وعقود", "Necklaces"], pendants: ["دلايات", "Pendants"],
    bangles: ["غوايش", "Bangles"], bracelets: ["أساور وإنسيالات", "Bracelets"],
    earrings: ["حلقان", "Earrings"], anklets: ["خلاخيل", "Anklets"],
    sets: ["أطقم وشبكات", "Bridal Sets"], bars: ["سبائك ذهبية", "Gold Bars"],
    coins: ["جنيهات ذهبية", "Gold Coins"],
  };
  const categoryLabel = categoryLabels[product.categorySlug]
    ? (isAr ? categoryLabels[product.categorySlug][0] : categoryLabels[product.categorySlug][1])
    : product.categorySlug;
  const displayName = cleanDisplayName(isAr ? product.nameAr : product.nameEn);
  const illustrative = isIllustrativeImage(activeImg);
  const galleryIndex = Math.max(0, product.gallery.indexOf(activeImg));

  const waMessage = encodeURIComponent(
    `${isAr ? "مرحبًا قصر إيهاب، استفسار عن القطعة:" : "Hello Ehab Gold, inquiry about:"} ${product.nameAr} (${activeVar.sku})`
  );

  return (
    <div className="container section-tight pdp-page">
      {/* Breadcrumbs */}
      <nav className="breadcrumbs" aria-label={isAr ? "مسار التنقل" : "Breadcrumb"}>
        <Link href={base}>{isAr ? "الرئيسية" : "Home"}</Link>
        <span>/</span>
        <Link href={`${base}/shop`}>{isAr ? "الكتالوج" : "Catalog"}</Link>
        <span>/</span>
        <Link href={`${base}/${["bars", "coins"].includes(product.categorySlug) ? "bullion" : "jewelry"}/${product.categorySlug}`}>
          {categoryLabel}
        </Link>
        <span>/</span>
        <span className="text-secondary" aria-current="page">{displayName}</span>
      </nav>

      {/* Main 58/42 PDP Layout */}
      <div className="pdp-grid">
        {/* Gallery */}
        <div>
          <div className="pdp-gallery" onClick={() => setZoomed(true)}>
            <Image
              src={activeImg}
              alt={illustrative ? (isAr ? `صورة توضيحية: ${displayName}` : `Illustrative image: ${displayName}`) : displayName}
              width={800} height={1000} sizes="(max-width: 768px) 100vw, 50vw" priority />
            {illustrative && (
              <span className="badge badge-illustrative product-illustrative">
                {isAr ? "صورة توضيحية — ليست صورة القطعة الفعلية" : "Illustrative photo — not the actual piece"}
              </span>
            )}
            {product.gallery.length > 1 && (
              <span className="pdp-gallery-count tabular" aria-live="polite">
                {galleryIndex + 1} / {product.gallery.length}
              </span>
            )}
            <button
              type="button"
              className="float-icon-btn pdp-zoom-btn"
              aria-label={isAr ? "تكبير الصورة" : "Zoom image"}
              onClick={(e) => {
                e.stopPropagation();
                setZoomed(true);
              }}
            >
              <ZoomIn size={18} />
            </button>
          </div>

          {product.gallery.length > 1 && (
            <div className="pdp-thumbs">
              {product.gallery.map((g, i) => (
                <button
                  key={g + i}
                  type="button"
                  className="pdp-thumb"
                  aria-pressed={activeImg === g}
                  aria-label={isAr ? `صورة المنتج ${i + 1} من ${product.gallery.length}` : `Product image ${i + 1} of ${product.gallery.length}`}
                  onClick={() => setActiveImg(g)}
                >
                  <Image src={g} alt="" width={152} height={184} sizes="76px" />
                </button>
              ))}
            </div>
          )}

        </div>

        {/* Sticky Buy Column (42%) */}
        <div className="pdp-buy-col"><div className="panel pdp-buy-panel">
          <div className="pdp-sku-row">
            <span className="text-xs text-muted"><bdi>{activeVar.sku}</bdi></span>
            {availBadge}
          </div>

          <h1 className="pdp-title">{displayName}</h1>

          <p className="pdp-desc">{isAr ? product.descriptionAr : product.descriptionEn}</p>

          {/* Price Block */}
          <div className="pdp-price-block">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <div className="pdp-price-label">{isAr ? "السعر النهائي التقديري للقطعة" : "Estimated Final Price"}</div>
                <div className="pdp-price tabular" aria-live="polite">
                  <bdi>{formatMoney(totalDisplayPrice, locale, currency)}</bdi>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setShowBreakdown((v) => !v)}
                aria-expanded={showBreakdown}
              >
                {isAr ? "تفاصيل السعر" : "Price Breakdown"}
                <ChevronDown size={14} />
              </button>
            </div>
            <div className="pdp-price-meta">
              {isAr
                ? `وقت السعر: ${formatMarketTime(rate.recordedAt, locale)} • شامل المعدن والمصنعية • التوصيل يُحسب في الدفع`
                : `Rate time: ${formatMarketTime(rate.recordedAt, locale)} • Includes metal & workmanship`}
            </div>

            {showBreakdown && (
              <div className="pdp-breakdown">
                  <div className="flex justify-between">
                    <span>{isAr ? `قيمة المعدن (${formatGrams(activeVar.billableMicroGrams, locale)} × ${formatMoney(activeVar.rateSellPerGramMinor, locale, currency)})` : `Metal (${formatGrams(activeVar.billableMicroGrams, locale)} × ${formatMoney(activeVar.rateSellPerGramMinor, locale, currency)})`}</span>
                    <bdi className="tabular font-semibold">{formatMoney(activeVar.metalMinor * qty, locale, currency)}</bdi>
                  </div>
                  <div className="flex justify-between">
                    <span>
                      {isAr ? "المصنعية" : "Workmanship"}
                      {product.supplierAllInclusive && (
                        <span className="badge badge-emerald" style={{ marginInlineStart: 6 }}>
                          {isAr ? "مشمولة بسعر المورد" : "Included by supplier"}
                        </span>
                      )}
                    </span>
                    <bdi className="tabular">{formatMoney(activeVar.workmanshipMinor * qty, locale, currency)}</bdi>
                  </div>
                  <div className="flex justify-between">
                    <span>{isAr ? "الفصوص والأحجار" : "Stones"}</span>
                    <bdi className="tabular">{formatMoney(activeVar.stonesMinor * qty, locale, currency)}</bdi>
                  </div>
                  <div className="flex justify-between text-xs text-muted">
                    <span>{isAr ? "متوسط سعر الجرام شامل" : "Effective all-in / gram"}</span>
                    <bdi className="tabular">{formatMoney(activeVar.effectivePerGramMinor, locale, currency)}</bdi>
                  </div>
              </div>
            )}
          </div>

          {/* Variant Selector */}
          {variants.length > 1 && (
            <div className="mb-4">
              <div className="pdp-variant-label">
                <span className="field-label" style={{ margin: 0 }}>
                  {isAr ? "اختاري المقاس / اللون (يغيّر الوزن والسعر)" : "Select Size / Color (updates weight & price)"}
                </span>
                <Link href={`${base}/size-guide`} className="btn-link text-xs">
                  {isAr ? "دليل المقاسات" : "Size Guide"}
                </Link>
              </div>
              <div className="pdp-variants" role="group" aria-label={isAr ? "المقاس واللون" : "Size and color"}>
                {variants.map((v) => {
                  const selected = v.id === activeVar.id;
                  const unavailable = v.availabilityState === "out_of_stock";
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => selectVariant(v)}
                      aria-pressed={selected}
                      aria-label={unavailable ? `${isAr ? v.labelAr : v.labelEn} — ${isAr ? "غير متاح حاليًا، لن يُستبدل تلقائيًا" : "unavailable, never substituted automatically"}` : undefined}
                      className={`pdp-variant ${unavailable ? "is-unavailable" : ""}`}
                    >
                      <span>{isAr ? v.labelAr : v.labelEn}</span>
                      <span className="pdp-variant-weight tabular">({formatGrams(v.billableMicroGrams, locale)})</span>
                      {unavailable && <span className="pdp-variant-weight">{isAr ? "نفد" : "out"}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Dual Band Independent Sizing & Engraving */}
          {product.isPairBands && (
            <div className="panel-ivory mb-4">
              <div className="font-semibold text-sm mb-3">
                {isAr ? "مقاسان ونقشان مستقلان للدبلتين:" : "Independent Sizing & Engraving for Each Band:"}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div className="field">
                  <label className="field-label text-xs" htmlFor="pdp-size-his">{isAr ? "مقاس الدبلة الأولى (الرجالي)" : "Band 1 Size (His)"}</label>
                  <input id="pdp-size-his" className="input tabular" value={sizeHis} onChange={(e) => setSizeHis(e.target.value)} />
                </div>
                <div className="field">
                  <label className="field-label text-xs" htmlFor="pdp-size-her">{isAr ? "مقاس الدبلة الثانية (الحريمي)" : "Band 2 Size (Her)"}</label>
                  <input id="pdp-size-her" className="input tabular" value={sizeHer} onChange={(e) => setSizeHer(e.target.value)} />
                </div>
                <div className="field">
                  <label className="field-label text-xs" htmlFor="pdp-engrave-his">{isAr ? "نقش الأولى (اختياري)" : "Engraving 1"}</label>
                  <input id="pdp-engrave-his" className="input" maxLength={16} value={engraveHis} onChange={(e) => setEngraveHis(e.target.value)} placeholder="A & M" />
                </div>
                <div className="field">
                  <label className="field-label text-xs" htmlFor="pdp-engrave-her">{isAr ? "نقش الثانية (اختياري)" : "Engraving 2"}</label>
                  <input id="pdp-engrave-her" className="input" maxLength={16} value={engraveHer} onChange={(e) => setEngraveHer(e.target.value)} placeholder="2026" />
                </div>
              </div>
            </div>
          )}

          {/* Indivisible Set Notice */}
          {product.isIndivisibleSet && components.length > 0 && (
            <div className="callout callout-warning mb-4 text-xs">
              <div>
                <strong>{isAr ? "طقم كامل غير قابل للتجزئة:" : "Indivisible Full Set:"}</strong>{" "}
                {isAr
                  ? "تُحجز مكوناته معًا كوحدة واحدة لمنع بيع قطعة داخله مرتين:"
                  : "All inner units are reserved atomically together:"}
                <ul style={{ margin: "6px 0 0", paddingInlineStart: 18 }}>
                  {components.map((c) => (
                    <li key={c.component_unit_id}>
                      <Link href={`${base}/products/${c.slug}`} className="btn-link">
                        {isAr ? c.name_ar : c.name_en}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Quantity for standard bullion ONLY */}
          {product.isStandardQty && canBuy && (
            <div className="field mb-4" style={{ maxWidth: 180 }}>
              <label className="field-label">{isAr ? "الكمية (منتج معياري)" : "Quantity"}</label>
              <div className="flex items-center gap-2">
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setQty((q) => Math.max(1, q - 1))}>−</button>
                <span className="tabular font-bold" style={{ minWidth: 32, textAlign: "center" }}>{qty}</span>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setQty((q) => Math.min(activeVar.maxQty || 10, q + 1))}>+</button>
              </div>
            </div>
          )}

          <div className="pdp-branch-line" aria-live="polite">
            {availBadge}
            <span>
              {isAr
                ? `المختار: ${activeVar.labelAr} • عيار ${activeVar.karat}`
                : `Selected: ${activeVar.labelEn} • ${activeVar.karat}K`}
            </span>
          </div>

          {/* Action Buttons or Out-Of-Stock Alert */}
          {canBuy ? (
            <div className="pdp-actions">
              <button
                type="button"
                className="btn btn-primary btn-lg w-full"
                disabled={busy}
                aria-busy={busy}
                onClick={() => handleAddToCart(false)}
              >
                <ShoppingBag size={18} />
                {isAr ? "أضيفي للسلة" : "Add to Bag"}
              </button>
              <div className="pdp-actions-row">
                <button
                  type="button"
                  className="btn btn-outline w-full"
                  disabled={busy}
                  onClick={() => handleAddToCart(true)}
                >
                  {isAr ? "اشتري الآن" : "Buy Now"}
                </button>
                <Link
                  href={`${base}/book?service=piece_tryon&productId=${product.id}&variantId=${activeVar.id}`}
                  className="btn btn-outline w-full"
                >
                  <Calendar size={17} />
                  {isAr ? "احجزي تجربة بالسيوف" : "Book Try-On"}
                </Link>
              </div>
            </div>
          ) : (
            <div className="panel-ivory">
              <p className="text-sm font-semibold text-burgundy mb-2">
                {activeVar.availabilityState === "transfer"
                  ? isAr ? "هذه النسخة موجودة في مخزن داخلي وتُتاح بعد تأكيد النقل." : "This variant requires branch transfer confirmation."
                  : isAr ? "هذه القطعة نفدت مؤقتًا — فعّلي تنبيه التوفر." : "Currently out of stock — subscribe for restock."}
              </p>
              {alertDone ? (
                <div className="callout callout-success text-sm">
                  {isAr ? "تم تسجيل طلب التنبيه بنجاح." : "Restock alert saved."}
                </div>
              ) : (
                <form onSubmit={handleRestockAlert} className="flex gap-2">
                  <input
                    className="input"
                    required
                    value={alertContact}
                    onChange={(e) => setAlertContact(e.target.value)}
                    placeholder={isAr ? "رقم الهاتف أو البريد للتنبيه" : "Phone or email"}
                  />
                  <button type="submit" className="btn btn-dark btn-sm">
                    <Bell size={15} />
                    {isAr ? "نبّهني" : "Notify"}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Secondary actions: Wishlist, Compare, WhatsApp helper */}
          <div className="pdp-secondary-actions">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              style={{ flex: 1 }}
              onClick={() =>
                toggleWishlist({
                  productId: product.id,
                  slug: product.slug,
                  nameAr: product.nameAr,
                  nameEn: product.nameEn,
                  imageUrl: activeVar.imageUrl,
                  karat: activeVar.karat,
                  priceMinor: activeVar.priceMinor,
                })
              }
            >
              <Heart size={15} fill={saved ? "currentColor" : "none"} />
              {saved ? (isAr ? "محفوظة" : "Saved") : (isAr ? "حفظ" : "Save")}
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              style={{ flex: 1 }}
              onClick={() => toggleCompare(product.id, isAr ? product.nameAr : product.nameEn)}
            >
              <Scale size={15} />
              {compared ? (isAr ? "بالمقارنة" : "Compared") : (isAr ? "مقارنة" : "Compare")}
            </button>
            <a
              href={`https://wa.me/201274777793?text=${waMessage}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-outline btn-sm"
              style={{ flex: 1 }}
              title={isAr ? "لا يُرسل تلقائيًا في وضع العرض" : "No automated sending"}
            >
              <MessageCircle size={15} />
              {isAr ? "مساعدة واتساب" : "WhatsApp Help"}
            </a>
          </div>

          <div className="pdp-assurance">
            <span className="flex items-center gap-2"><ShieldCheck size={14} color="#17634C" /> {isAr ? "تثبيت السعر يتم فقط عند شاشة مراجعة الدفع لمدة 5 دقائق." : "Price lock occurs only at checkout review for 5 min."}</span>
            <span>{isAr ? "تخضع القطعة لسياسة المقاس والتبديل المعتمدة وقت الشراء." : "Covered by purchase-time resizing & exchange policy."}</span>
          </div>
        </div></div>
      </div>

      <div className="pdp-details">
        <details className="pdp-accordion" open>
          <summary>
            <span>{isAr ? "المواصفات الدقيقة والوزن" : "Specifications & Weight"}</span>
            <ChevronDown size={18} aria-hidden="true" />
          </summary>
          <div className="pdp-accordion-body">
            <div className="data-table-wrap">
            <table className="data-table">
              <tbody>
                <tr>
                  <td className="text-secondary">{isAr ? "رمز التصميم / المتغير" : "Design / Variant SKU"}</td>
                  <td className="font-semibold"><bdi>{activeVar.sku}</bdi></td>
                </tr>
                <tr>
                  <td className="text-secondary">{isAr ? "العيار والدمغة" : "Karat & Purity"}</td>
                  <td className="font-semibold"><bdi>{activeVar.karat}K ({activeVar.karat === 24 ? "999.9" : activeVar.karat === 21 ? "875" : activeVar.karat === 22 ? "916" : activeVar.karat === 18 ? "750" : "585"})</bdi></td>
                </tr>
                <tr>
                  <td className="text-secondary">{isAr ? "الوزن الإجمالي" : "Gross Weight"}</td>
                  <td className="tabular font-semibold"><bdi>{formatGrams(activeVar.grossMicroGrams, locale)}</bdi></td>
                </tr>
                <tr>
                  <td className="text-secondary">{isAr ? "وزن المكونات غير الذهبية (الفصوص)" : "Non-Gold Weight (Stones)"}</td>
                  <td className="tabular"><bdi>{formatGrams(activeVar.nonGoldMicroGrams, locale)}</bdi></td>
                </tr>
                <tr>
                  <td className="text-secondary">{isAr ? "وزن الذهب القابل للتسعير" : "Billable Gold Weight"}</td>
                  <td className="tabular font-bold text-gold"><bdi>{formatGrams(activeVar.billableMicroGrams, locale)}</bdi></td>
                </tr>
                {product.pieceCount > 1 && (
                  <tr>
                    <td className="text-secondary">{isAr ? "عدد القطع المشمولة في السعر" : "Pieces Included"}</td>
                    <td className="font-semibold">{isAr ? `${product.pieceCount} قطع` : `${product.pieceCount} pieces`}</td>
                  </tr>
                )}
                {(product.dimensionsAr || product.dimensionsEn) && (
                  <tr>
                    <td className="text-secondary">{isAr ? "الأبعاد" : "Dimensions"}</td>
                    <td>{isAr ? product.dimensionsAr : product.dimensionsEn}</td>
                  </tr>
                )}
                {(product.stonesDescAr || product.stonesDescEn) && (
                  <tr>
                    <td className="text-secondary">{isAr ? "الفصوص والأحجار" : "Stones"}</td>
                    <td>{isAr ? product.stonesDescAr : product.stonesDescEn}</td>
                  </tr>
                )}
                {(product.claspAr || product.claspEn) && (
                  <tr>
                    <td className="text-secondary">{isAr ? "نوع القفل" : "Clasp"}</td>
                    <td>{isAr ? product.claspAr : product.claspEn}</td>
                  </tr>
                )}
                {activeVar.certificateCode && (
                  <tr>
                    <td className="text-secondary">{isAr ? "رقم الشهادة" : "Certificate Code"}</td>
                    <td>
                      <Link href={`${base}/certificates/verify?code=${encodeURIComponent(activeVar.certificateCode)}`} className="btn-link">
                        <bdi>{activeVar.certificateCode}</bdi>
                      </Link>
                    </td>
                  </tr>
                )}
                <tr>
                  <td className="text-secondary">{isAr ? "محتويات العبوة" : "Package Contents"}</td>
                  <td className="text-sm">{isAr ? product.packageContentsAr : product.packageContentsEn}</td>
                </tr>
              </tbody>
            </table>
                      </div>
          </div>
        </details>
        <details className="pdp-accordion">
          <summary>
            <span>{isAr ? "التوصيل والاستبدال والشهادة" : "Delivery, exchange & certificate"}</span>
            <ChevronDown size={18} aria-hidden="true" />
          </summary>
          <div className="pdp-accordion-body">
            <p>
              {isAr
                ? "يُحسب التوصيل المؤمّن داخل مراجعة الطلب قبل الدفع، ولا يُضاف أي مبلغ بعد تأكيدك للإجمالي. تثبيت السعر وحجز الوحدة يتمّان فقط عند إصدار عرض السعر في خطوة المراجعة."
                : "Insured delivery is calculated inside checkout review before payment; nothing is added after you confirm the total. Price lock and unit hold happen only when the quote is issued at review."}
            </p>
            <p>
              {activeVar.certificateCode
                ? (isAr ? "لهذه النسخة رمز شهادة ظاهر في المواصفات ويمكن التحقق منه قبل الشراء." : "This variant carries a certificate code shown in the specifications, verifiable before purchase.")
                : (isAr ? "اسألي الفرع عن شهادة القطعة ودمغتها قبل إتمام الشراء." : "Ask the branch about this piece's certificate and hallmark before completing purchase.")}
            </p>
          </div>
        </details>
      </div>

      {/* Alternatives (Same Karat / Similar Price) */}
      {(sameKaratAlts.length > 0 || priceAlts.length > 0) && (
        <section className="section">
          <h2 className="section-title mb-4">
            {isAr ? "بدائل متاحة بنفس العيار" : "Available Alternatives in Same Karat"}
          </h2>
          <div className="product-grid">
            {sameKaratAlts.map((item) => (
              <ProductCard key={item.id} item={item} marketCode={marketCode} locale={locale} />
            ))}
          </div>
        </section>
      )}

      {/* Mobile sticky purchase bar (T21) */}
      <div className="pdp-sticky-bar">
        <div className="pdp-sticky-price">
          <span>{isAr ? `عيار ${activeVar.karat}` : `${activeVar.karat}K`}</span>
          <strong className="tabular">{formatMoney(activeVar.priceMinor * qty, locale, currency)}</strong>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          disabled={!canBuy || busy}
          aria-busy={busy}
          onClick={() => handleAddToCart(false)}
        >
          {canBuy ? (isAr ? "أضيفي للسلة" : "Add to bag") : (isAr ? "غير متاحة حاليًا" : "Unavailable")}
        </button>
      </div>

      {/* Zoom Modal */}
      {zoomed && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={isAr ? "تكبير صورة القطعة" : "Zoom product image"} onClick={() => setZoomed(false)} onKeyDown={(e) => { if (e.key === "Escape") setZoomed(false); }} tabIndex={-1}>
          <div className="modal-card" style={{ maxWidth: 760, padding: 12 }} onClick={(e) => e.stopPropagation()}>
            <Image src={activeImg} alt={isAr ? product.nameAr : product.nameEn} style={{ width: "100%", borderRadius: 2 }}  width={800} height={1000} sizes="(max-width: 768px) 100vw, 50vw" />
            <div className="flex justify-between items-center mt-2">
              <span className="text-xs text-muted">{isAr ? product.nameAr : product.nameEn}</span>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setZoomed(false)}>
                {isAr ? "إغلاق" : "Close"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
