"use client";

import React, { useEffect, useRef, useState } from "react";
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
import {
  isPurchasableAvailability,
  splitPdpAlternatives,
  validatePairCustomization,
  type AlternativeMatch,
} from "@/lib/ux-integrity";
import { validateAlertContact, type AlertChannel } from "@/lib/ux-forms";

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
  initialVariantId,
  initialCustomization,
}: {
  initialVariantId?: string;
  /** UX-020: customization carried back from size guide / certificate. */
  initialCustomization?: { qty?: string; sizeHis?: string; sizeHer?: string; engraveHis?: string; engraveHer?: string };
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
    alternatives: Array<CatalogItemView & { match: AlternativeMatch }>;
    complements: Array<CatalogItemView & { match: AlternativeMatch }>;
    alternativesRefVariantId: string | null;
    rate: { id: string; status: string; recordedAt: string; sourceName: string };
    currency: "EGP";
  };
  marketCode: MarketCode;
  locale: Locale;
}) {
  const isAr = locale === "ar";
  const base = `/${marketCode}/${locale}`;
  const router = useRouter();
  const { refreshCart, isInWishlist, toggleWishlist, isCompared, toggleCompare, toast, openCart } = useStore();
  const { product, variants, components, rate, currency } = data;

  const initialVariant = initialVariantId ? variants.find((v) => v.id === initialVariantId) : undefined;
  const [selectedVarId, setSelectedVarId] = useState(initialVariant?.id ?? variants[0]?.id ?? "");
  const [selectionNeedsConfirm, setSelectionNeedsConfirm] = useState(Boolean(initialVariantId && !initialVariant));
  const activeVar = variants.find((v) => v.id === selectedVarId) ?? variants[0];
  const [activeImg, setActiveImg] = useState(activeVar?.imageUrl ?? product.imageUrl);
  const [zoomed, setZoomed] = useState(false);
  const zoomBtnRef = useRef<HTMLButtonElement>(null);
  const zoomCloseRef = useRef<HTMLButtonElement>(null);
  const zoomBackdropRef = useRef<HTMLDivElement>(null);
  // UX-067/078: zoom dialog owns focus, traps Tab, Escape closes, and focus
  // returns to the exact zoom button (never BODY). Zoom-only change.
  useEffect(() => {
    if (!zoomed) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    zoomCloseRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setZoomed(false); return; }
      if (e.key !== "Tab") return;
      const items = zoomBackdropRef.current
        ? Array.from(zoomBackdropRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'))
        : [];
      if (!items.length) { e.preventDefault(); return; }
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      else if (!zoomBackdropRef.current?.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKey, true);
      zoomBtnRef.current?.focus();
    };
  }, [zoomed]);
  const [qty, setQty] = useState(() => {
    const q = Number(initialCustomization?.qty);
    return Number.isInteger(q) && q >= 1 && q <= 10 ? q : 1;
  });
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [busy, setBusy] = useState(false);

  // Dual band independent sizing & engraving
  const [sizeHis, setSizeHis] = useState(initialCustomization?.sizeHis ?? "");
  const [sizeHer, setSizeHer] = useState(initialCustomization?.sizeHer ?? "");
  const [pairTouched, setPairTouched] = useState(false);
  const [engraveHis, setEngraveHis] = useState(initialCustomization?.engraveHis ?? "");
  const [engraveHer, setEngraveHer] = useState(initialCustomization?.engraveHer ?? "");

  // UX-021 restock alert: local-only until a sending channel is approved.
  const [alertContact, setAlertContact] = useState("");
  const [alertChannel, setAlertChannel] = useState<AlertChannel>("whatsapp");
  const [alertConsent, setAlertConsent] = useState(false);
  const [alertError, setAlertError] = useState<string | null>(null);
  const [alertDone, setAlertDone] = useState(false);
  const [savedStockAlerts, setSavedStockAlerts] = useState<Array<Record<string, string>>>([]);
  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      try {
        const raw = window.localStorage.getItem("eg-stock-alerts-v1");
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) setSavedStockAlerts(parsed);
      } catch { /* storage unavailable */ }
    });
    return () => { cancelled = true; };
  }, []);
  // UX-014 alternatives/complements for the currently selected variant.
  const [altState, setAltState] = useState(() => ({
    refVariantId: data.alternativesRefVariantId,
    alternatives: data.alternatives,
    complements: data.complements,
  }));

  const [altError, setAltError] = useState(false);
  useEffect(() => {
    if (!activeVar || altState.refVariantId === activeVar.id) return;
    let cancelled = false;
    const ref = {
      productId: product.id,
      categorySlug: product.categorySlug,
      sizeValue: activeVar.sizeValue,
      lengthCm: activeVar.lengthCm,
      karat: activeVar.karat,
      priceMinor: activeVar.priceMinor,
    };
    const dim = activeVar.sizeValue
      ? `&size=${activeVar.sizeValue}`
      : activeVar.lengthCm
        ? `&length=${activeVar.lengthCm}`
        : "";
    Promise.all([
      fetch(`/api/v1/catalog?category=${encodeURIComponent(product.categorySlug)}&availability=in_stock&limit=60${dim}`).then((r) => (r.ok ? r.json() : Promise.reject(new Error("catalog")))),
      fetch(`/api/v1/catalog?availability=in_stock&limit=120`).then((r) => (r.ok ? r.json() : Promise.reject(new Error("catalog")))),
    ])
      .then(async ([sameCat, all]) => {
        let pool: CatalogItemView[] = sameCat.items ?? [];
        if (dim && pool.every((i: CatalogItemView) => i.id === product.id)) {
          const fallback = await fetch(
            `/api/v1/catalog?category=${encodeURIComponent(product.categorySlug)}&availability=in_stock&limit=60`
          ).then((r) => (r.ok ? r.json() : { items: [] }));
          pool = fallback.items ?? [];
        }
        if (cancelled) return;
        const split = splitPdpAlternatives(
          [...pool, ...(all.items ?? []).filter((i: CatalogItemView) => i.categorySlug !== product.categorySlug)],
          ref
        );
        setAltState({ refVariantId: activeVar.id, alternatives: split.alternatives, complements: split.complements });
        setAltError(false);
      })
      .catch(() => {
        if (cancelled) return;
        setAltState((prev) => ({ ...prev, refVariantId: activeVar.id }));
        setAltError(true);
      });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeVar?.id]);

  if (!activeVar) return null;

  const saved = isInWishlist(product.id, activeVar.id);
  const compared = isCompared(product.id, activeVar.id);

  const selectVariant = (v: PdpVariant) => {
    setSelectedVarId(v.id);
    setSelectionNeedsConfirm(false);
    if (v.imageUrl) setActiveImg(v.imageUrl);
    setQty(1);
    // UX-001/079: variant identity lives in the URL so refresh, back,
    // locale switch, size-guide return and sharing keep the same piece.
    const url = new URL(window.location.href);
    url.searchParams.set("variantId", v.id);
    router.replace(`${url.pathname}?${url.searchParams.toString()}`, { scroll: false });
  };

  const pair = product.isPairBands ? validatePairCustomization({ sizeHis, sizeHer, engraveHis, engraveHer }) : null;
  const canBuy = !selectionNeedsConfirm && isPurchasableAvailability(activeVar.availabilityState);
  const totalDisplayPrice = activeVar.priceMinor * qty;

  const handleAddToCart = async (goCheckout = false) => {
    if (!canBuy) return;
    if (pair && !pair.ok) { setPairTouched(true); return; }
    const options = pair?.ok ? { ...pair.value } : {};
    if (goCheckout && !product.isPairBands) {
      const sp = new URLSearchParams({
        buyNow: product.id,
        variantId: activeVar.id,
        qty: String(qty),
        ...(activeVar.unitId ? { unitId: activeVar.unitId } : {}),
      });
      router.push(`${base}/checkout?${sp.toString()}`);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/v1/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          variantId: activeVar.id,
          unitId: activeVar.unitId,
          quantity: qty,
          options,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(isAr ? json.messageAr || "تعذرت الإضافة" : json.messageEn || "Could not add", "warning");
      } else if (goCheckout) {
        await refreshCart();
        router.push(`${base}/checkout`);
      } else {
        await refreshCart();
        openCart();
      }
    } finally {
      setBusy(false);
    }
  };

  const shareExactVariant = async () => {
    const url = `${window.location.origin}${base}/products/${product.slug}?variantId=${encodeURIComponent(activeVar.id)}`;
    try {
      if (navigator.share) await navigator.share({ title: displayName, url });
      else {
        await navigator.clipboard.writeText(url);
        toast(isAr ? "اتنسخ رابط نفس المقاس واللون" : "Link to this exact size and color copied", "success");
      }
    } catch { /* user cancelled share sheet */ }
  };

  const persistStockAlerts = (next: Array<Record<string, string>>) => {
    setSavedStockAlerts(next);
    try { window.localStorage.setItem("eg-stock-alerts-v1", JSON.stringify(next)); } catch {}
  };
  const handleRestockAlert = (e: React.FormEvent) => {
    e.preventDefault();
    setAlertError(null);
    const contact = validateAlertContact(alertChannel, alertContact);
    if (!contact.ok) {
      setAlertError(isAr ? contact.messageAr : contact.messageEn);
      return;
    }
    if (!alertConsent) {
      setAlertError(isAr
        ? "لازم توافق على حفظ التنبيه محليًا في هذا المتصفح أولًا."
        : "Please consent to saving this alert locally in this browser first.");
      return;
    }
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      productId: product.id,
      variantId: activeVar.id,
      sku: activeVar.sku,
      variantLabelAr: activeVar.labelAr,
      variantLabelEn: activeVar.labelEn,
      channel: alertChannel,
      contact: contact.normalized,
      createdAt: new Date().toISOString(),
    };
    const deduped = savedStockAlerts.filter(
      (a) => !(a.variantId === entry.variantId && a.channel === entry.channel && a.contact === entry.contact)
    );
    persistStockAlerts([entry, ...deduped].slice(0, 30));
    setAlertDone(true);
    toast(
      isAr
        ? "اتحفظ التنبيه في هذا المتصفح فقط. لا إرسال واتساب أو بريد مفعّل حاليًا، فلن تصلك رسالة الآن."
        : "Alert saved in this browser only. No WhatsApp/email sending is active yet, so no message will arrive now.",
      "success"
    );
  };
  const cancelStockAlert = (id: string) => {
    persistStockAlerts(savedStockAlerts.filter((a) => a.id !== id));
    setAlertDone(false);
  };
  const myStockAlerts = savedStockAlerts.filter((a) => a.variantId === activeVar.id);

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
    `${isAr ? "مرحبًا قصر إيهاب، استفسار عن القطعة:" : "Hello Ehab Gold, inquiry about:"} ${isAr ? product.nameAr : product.nameEn} (${activeVar.sku}) — ${isAr ? activeVar.labelAr : activeVar.labelEn}${activeVar.certificateCode ? ` — ${isAr ? "شهادة" : "certificate"} ${activeVar.certificateCode}` : ""}`
  );
  // UX-020/079: leaving for the size guide or certificate check carries
  // the exact variant + customization back, never a reset default.
  const returnParams = new URLSearchParams({ variantId: activeVar.id });
  if (qty > 1) returnParams.set("qty", String(qty));
  if (sizeHis) returnParams.set("sizeHis", sizeHis);
  if (sizeHer) returnParams.set("sizeHer", sizeHer);
  if (engraveHis) returnParams.set("engraveHis", engraveHis);
  if (engraveHer) returnParams.set("engraveHer", engraveHer);
  const productReturnTo = `${base}/products/${product.slug}?${returnParams.toString()}`;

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

      {selectionNeedsConfirm && (
        <div className="callout callout-warning mb-4" role="alert">
          <span>{isAr ? "المقاس واللون اللي في الرابط مش متاحين حاليًا، ومستبدلناهمش بصمت. اختار مقاسًا ولونًا من الخيارات تحت قبل الشراء." : "The size and color in this link are unavailable and were not silently substituted. Choose a size and color below before buying."}</span>
        </div>
      )}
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
              ref={zoomBtnRef}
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
                <div className="pdp-price-label">{qty > 1 ? (isAr ? `إجمالي ${qty} وحدات بيع (${qty * product.pieceCount} قطعة)` : `Total for ${qty} sale units (${qty * product.pieceCount} pieces)`) : product.pieceCount > 1 ? (isAr ? `سعر الوحدة شامل ${product.pieceCount} قطع` : `Unit price including ${product.pieceCount} pieces`) : (isAr ? "السعر النهائي التقديري للقطعة" : "Estimated Final Price")}</div>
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
            {qty > 1 && (
              <div className="pdp-price-meta tabular">
                {isAr
                  ? `سعر الوحدة ${formatMoney(activeVar.priceMinor, locale, currency)} × ${qty} • إجمالي الوزن القابل للتسعير ${formatGrams(activeVar.billableMicroGrams * qty, locale)}`
                  : `Unit price ${formatMoney(activeVar.priceMinor, locale, currency)} × ${qty} • total billable weight ${formatGrams(activeVar.billableMicroGrams * qty, locale)}`}
              </div>
            )}
            <div className="pdp-price-meta">
              {isAr
                ? `وقت السعر: ${formatMarketTime(rate.recordedAt, locale)} • شامل المعدن والمصنعية • التوصيل يُحسب في الدفع`
                : `Rate time: ${formatMarketTime(rate.recordedAt, locale)} • Includes metal & workmanship`}
            </div>

            {showBreakdown && (
              <div className="pdp-breakdown">
                  <div className="flex justify-between">
                    <span>{isAr ? `قيمة المعدن (${qty} × ${formatGrams(activeVar.billableMicroGrams, locale)} × ${formatMoney(activeVar.rateSellPerGramMinor, locale, currency)})` : `Metal (${qty} × ${formatGrams(activeVar.billableMicroGrams, locale)} × ${formatMoney(activeVar.rateSellPerGramMinor, locale, currency)})`}</span>
                    <bdi className="tabular font-semibold">{formatMoney(activeVar.metalMinor * qty, locale, currency)}</bdi>
                  </div>
                  <div className="flex justify-between">
                    <span>
                      {isAr ? `المصنعية (${qty} × ${formatMoney(activeVar.workmanshipMinor, locale, currency)})` : `Workmanship (${qty} × ${formatMoney(activeVar.workmanshipMinor, locale, currency)})`}
                      {product.supplierAllInclusive && (
                        <span className="badge badge-emerald" style={{ marginInlineStart: 6 }}>
                          {isAr ? "مشمولة بسعر المورد" : "Included by supplier"}
                        </span>
                      )}
                    </span>
                    <bdi className="tabular">{formatMoney(activeVar.workmanshipMinor * qty, locale, currency)}</bdi>
                  </div>
                  <div className="flex justify-between">
                    <span>{isAr ? `الفصوص والأحجار (${qty} × ${formatMoney(activeVar.stonesMinor, locale, currency)})` : `Stones (${qty} × ${formatMoney(activeVar.stonesMinor, locale, currency)})`}</span>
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
                <Link href={`${base}/size-guide?variantId=${encodeURIComponent(activeVar.id)}&returnTo=${encodeURIComponent(productReturnTo)}`} className="btn-link text-xs">
                  {isAr ? "دليل المقاسات" : "Size Guide"}
                </Link>
              </div>
              <div className="pdp-variants" role="group" aria-label={isAr ? "المقاس واللون" : "Size and color"}>
                {variants.map((v) => {
                  const selected = v.id === activeVar.id;
                  const unavailable = !isPurchasableAvailability(v.availabilityState);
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
                      {unavailable && <span className="pdp-variant-weight">{v.availabilityState === "transfer" ? (isAr ? "نقل" : "transfer") : (isAr ? "نفد" : "out")}</span>}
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
                  <input id="pdp-size-his" className="input tabular" inputMode="decimal" placeholder={isAr ? "مثال ٢٠" : "e.g. 20"} aria-invalid={Boolean(pairTouched && pair && !pair.ok && pair.field === "sizeHis")} value={sizeHis} onChange={(e) => setSizeHis(e.target.value)} />
                </div>
                <div className="field">
                  <label className="field-label text-xs" htmlFor="pdp-size-her">{isAr ? "مقاس الدبلة الثانية (الحريمي)" : "Band 2 Size (Her)"}</label>
                  <input id="pdp-size-her" className="input tabular" inputMode="decimal" placeholder={isAr ? "مثال ١٥" : "e.g. 15"} aria-invalid={Boolean(pairTouched && pair && !pair.ok && pair.field === "sizeHer")} value={sizeHer} onChange={(e) => setSizeHer(e.target.value)} />
                </div>
                <div className="field">
                  <label className="field-label text-xs" htmlFor="pdp-engrave-his">{isAr ? "نقش الأولى (اختياري)" : "Engraving 1"}</label>
                  <input id="pdp-engrave-his" className="input" maxLength={64} value={engraveHis} onChange={(e) => setEngraveHis(e.target.value)} placeholder="A & M" />
                </div>
                <div className="field">
                  <label className="field-label text-xs" htmlFor="pdp-engrave-her">{isAr ? "نقش الثانية (اختياري)" : "Engraving 2"}</label>
                  <input id="pdp-engrave-her" className="input" maxLength={64} value={engraveHer} onChange={(e) => setEngraveHer(e.target.value)} placeholder="2026" />
                </div>
              </div>
              <p className="text-xs text-muted mt-2">
                {isAr ? "المقاس برقم صحيح أو نص مقاس بين 14 و22. مش عارف المقاس؟ احفظ القطعة أو احجز قياسًا في الفرع بدل التخمين." : "Whole or half sizes 14–22. Not sure? Save the piece or book a branch fitting instead of guessing."}{" "}
                <Link href={`${base}/book?service=sizing_service&productId=${product.id}&variantId=${activeVar.id}`} className="btn-link">{isAr ? "حجز قياس" : "Book a fitting"}</Link>{" "}
                <Link href={`${base}/size-guide?variantId=${encodeURIComponent(activeVar.id)}&returnTo=${encodeURIComponent(productReturnTo)}`} className="btn-link">{isAr ? "دليل المقاسات" : "Size guide"}</Link>
              </p>
              {pairTouched && pair && !pair.ok && <p className="field-error" role="alert">{isAr ? pair.messageAr : pair.messageEn}</p>}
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
                disabled={busy || (pairTouched && Boolean(pair && !pair.ok))}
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
                  disabled={busy || (pairTouched && Boolean(pair && !pair.ok))}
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
              <p className="text-xs text-secondary mb-3">
                {isAr
                  ? `التنبيه على نفس المتغير بالظبط: ${activeVar.labelAr} (${activeVar.sku}). الحفظ محلي في هذا المتصفح فقط، ولا توجد قناة إرسال واتساب أو بريد مفعّلة حاليًا، فلن تصلك رسالة عند التوفر حتى تُفعّل القناة. تقدر تلغي التنبيه من هنا في أي وقت.`
                  : `Alert for this exact variant: ${activeVar.labelEn} (${activeVar.sku}). Saved locally in this browser only; no WhatsApp/email sending is active yet, so no message will arrive when it returns. Cancel it here any time.`}
              </p>
              {alertDone && (
                <div className="callout callout-success text-sm mb-3" role="status">
                  {isAr ? "اتحفظ التنبيه محليًا لهذا المتغير. لا إرسال حقيقي مفعّل حاليًا." : "Alert saved locally for this variant. No real sending is active yet."}
                </div>
              )}
              <form onSubmit={handleRestockAlert} className="flex-col gap-2" noValidate>
                <div className="field">
                  <label className="field-label text-xs" htmlFor="restock-channel">{isAr ? "قناة التنبيه المفضلة" : "Preferred alert channel"}</label>
                  <select id="restock-channel" className="select" value={alertChannel}
                    onChange={(e) => setAlertChannel(e.target.value as AlertChannel)}>
                    <option value="whatsapp">{isAr ? "واتساب (عند تفعيل الإرسال)" : "WhatsApp (once sending is enabled)"}</option>
                    <option value="email">{isAr ? "بريد إلكتروني (عند تفعيل الإرسال)" : "Email (once sending is enabled)"}</option>
                  </select>
                </div>
                <div className="field">
                  <label className="field-label text-xs" htmlFor="restock-contact">
                    {alertChannel === "email" ? (isAr ? "البريد الإلكتروني" : "Email") : (isAr ? "رقم الموبايل لواتساب" : "Mobile number for WhatsApp")}
                  </label>
                  <input
                    id="restock-contact"
                    className="input"
                    type={alertChannel === "email" ? "email" : "tel"}
                    inputMode={alertChannel === "email" ? "email" : "tel"}
                    autoComplete={alertChannel === "email" ? "email" : "tel"}
                    dir={alertChannel === "email" ? "ltr" : undefined}
                    required
                    aria-invalid={Boolean(alertError)}
                    value={alertContact}
                    onChange={(e) => setAlertContact(e.target.value)}
                    placeholder={alertChannel === "email" ? "name@example.com" : "01012345678"}
                  />
                </div>
                <label className="flex items-start gap-2 text-xs text-secondary">
                  <input type="checkbox" checked={alertConsent} onChange={(e) => setAlertConsent(e.target.checked)} />
                  <span>{isAr
                    ? "أوافق على حفظ هذا التنبيه وبيانات التواصل محليًا في هذا المتصفح فقط، وأفهم أنه لا إرسال حقيقيًا مفعّلًا حاليًا."
                    : "I agree to save this alert and contact locally in this browser only, and understand no real sending is active yet."}</span>
                </label>
                {alertError && <div className="callout callout-error text-xs" role="alert">{alertError}</div>}
                <button type="submit" className="btn btn-dark btn-sm" style={{ minHeight: 44 }}>
                  <Bell size={15} />
                  {isAr ? "احفظ تنبيه التوفر محليًا" : "Save restock alert locally"}
                </button>
              </form>
              {myStockAlerts.length > 0 && (
                <ul className="flex-col gap-1 text-xs mt-3" aria-label={isAr ? "تنبيهاتي المحفوظة لهذا المتغير" : "My saved alerts for this variant"}>
                  {myStockAlerts.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-2">
                      <span>{a.channel === "email" ? (isAr ? "بريد" : "Email") : (isAr ? "واتساب" : "WhatsApp")}: <bdi>{a.contact}</bdi> — {isAr ? a.variantLabelAr : a.variantLabelEn}</span>
                      <button type="button" className="btn btn-outline btn-sm" style={{ minHeight: 44 }}
                        aria-label={isAr ? `إلغاء تنبيه ${a.contact}` : `Cancel alert for ${a.contact}`}
                        onClick={() => cancelStockAlert(a.id)}>
                        {isAr ? "إلغاء التنبيه" : "Cancel alert"}
                      </button>
                    </li>
                  ))}
                </ul>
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
                  variantId: activeVar.id,
                  variantLabelAr: activeVar.labelAr,
                  variantLabelEn: activeVar.labelEn,
                  availabilityState: activeVar.availabilityState,
                }, isAr ? "المفضلة" : "Wishlist")
              }
            >
              <Heart size={15} fill={saved ? "currentColor" : "none"} />
              {saved ? (isAr ? "محفوظة" : "Saved") : (isAr ? "حفظ" : "Save")}
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              style={{ flex: 1 }}
              aria-pressed={compared}
              aria-label={isAr
                ? `مقارنة ${product.nameAr} — ${activeVar.labelAr}`
                : `Compare ${product.nameEn} — ${activeVar.labelEn}`}
              onClick={() => toggleCompare(product.id, isAr ? product.nameAr : product.nameEn, {
                variantId: activeVar.id,
                variantLabelAr: activeVar.labelAr,
                variantLabelEn: activeVar.labelEn,
              })}
            >
              <Scale size={15} />
              {compared ? (isAr ? "بالمقارنة" : "Compared") : (isAr ? "مقارنة" : "Compare")}
            </button>
            <button type="button" className="btn btn-outline btn-sm" style={{ flex: 1 }} onClick={shareExactVariant}>
              {isAr ? "مشاركة نفس المقاس" : "Share this size"}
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

          <p className="text-xs text-muted" style={{ margin: "8px 0 0" }}>
            {isAr
              ? `واتساب يفتح برسالة جاهزة فيها اسم القطعة ورمزها (${activeVar.sku}) ومقاسها/لونها المختار، من غير أي بيانات شخصية، ولا يُرسل تلقائيًا.`
              : `WhatsApp opens with a ready message naming this piece, its SKU (${activeVar.sku}) and chosen size/color, with no personal data, and never sends automatically.`}
          </p>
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
                      <Link href={`${base}/certificates/verify?code=${encodeURIComponent(activeVar.certificateCode)}&returnTo=${encodeURIComponent(productReturnTo)}`} className="btn-link">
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

      {/* UX-014: same-job alternatives first, complements separately */}
      {(altState.alternatives.length > 0 || altState.complements.length > 0) && (
        <section className="section">
          {altError && (
            <p className="text-xs text-muted" role="status">
              {isAr ? "تعذر تحديث البدائل للمقاس الحالي، فالمعروض آخر قائمة وصلتنا. راجع مقاس كل قطعة قبل الاختيار." : "Could not refresh alternatives for the current size; showing the last list received. Check each piece's size before choosing."}
            </p>
          )}
          {altState.alternatives.length > 0 && (
            <>
              <h2 className="section-title mb-2">
                {isAr ? `بدائل ${categoryLabel} بنفس المقاس` : `${categoryLabel} alternatives in the same size`}
              </h2>
              <p className="text-sm text-secondary mb-4">
                {isAr
                  ? `مرتبة: نفس الفئة والمقاس وداخل سعر القطعة الحالية (${formatMoney(activeVar.priceMinor, locale, currency)}) أولًا. أي قطعة فوق السقف مكتوب عليها صراحة.`
                  : `Ordered: same category and size, within this piece's price (${formatMoney(activeVar.priceMinor, locale, currency)}) first. Anything over the cap is labelled.`}
              </p>
              <div className="product-grid">
                {altState.alternatives.map((item) => (
                  <div key={item.id}>
                    <ProductCard item={item} marketCode={marketCode} locale={locale}
                      exactMatchLabel={isAr ? item.variantLabelAr : item.variantLabelEn} />
                    <p className="text-xs mt-1" role="status">
                      {item.match === "exact"
                        ? isAr ? "نفس الفئة والمقاس وداخل السقف" : "Same category and size, within cap"
                        : item.match === "same_size_over_cap"
                          ? isAr ? `نفس المقاس لكن فوق سقفك بمقدار ${formatMoney(item.priceMinor - activeVar.priceMinor, locale, currency)}` : `Same size but over your cap by ${formatMoney(item.priceMinor - activeVar.priceMinor, locale, currency)}`
                          : isAr ? "نفس الفئة، مقاس مختلف — راجع المقاس" : "Same category, different size — check the size"}
                    </p>
                  </div>
                ))}
              </div>
            </>
          )}
          {altState.complements.length > 0 && (
            <>
              <h2 className="section-title mb-2 mt-6">
                {isAr ? "قطع تكمّلها" : "Pieces that complement it"}
              </h2>
              <p className="text-sm text-secondary mb-4">
                {isAr ? "دي مش بدائل لنفس القطعة، دي قطع مختلفة تتلبس معاها." : "These are not substitutes for this piece; they are different pieces worn with it."}
              </p>
              <div className="product-grid">
                {altState.complements.map((item) => (
                  <ProductCard key={item.id} item={item} marketCode={marketCode} locale={locale}
                    exactMatchLabel={isAr ? item.variantLabelAr : item.variantLabelEn} />
                ))}
              </div>
            </>
          )}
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
          disabled={!canBuy || busy || (pairTouched && Boolean(pair && !pair.ok))}
          aria-busy={busy}
          onClick={() => handleAddToCart(false)}
        >
          {canBuy ? (isAr ? "أضيفي للسلة" : "Add to bag") : (isAr ? "غير متاحة حاليًا" : "Unavailable")}
        </button>
      </div>

      {/* Zoom Modal */}
      {zoomed && (
        <div ref={zoomBackdropRef} className="modal-backdrop" role="dialog" aria-modal="true" aria-label={isAr ? `تكبير صورة: ${displayName}` : `Zoom image: ${displayName}`} onClick={() => setZoomed(false)}>
          <div className="modal-card" style={{ maxWidth: 760, padding: 12 }} onClick={(e) => e.stopPropagation()}>
            <Image src={activeImg} alt={illustrative ? (isAr ? `صورة توضيحية مكبرة: ${displayName}` : `Enlarged illustrative image: ${displayName}`) : displayName} style={{ width: "100%", borderRadius: 2 }}  width={800} height={1000} sizes="(max-width: 768px) 100vw, 50vw" />
            <div className="flex justify-between items-center mt-2 gap-3 flex-wrap">
              <span className="text-xs text-muted">
                {displayName}{illustrative ? (isAr ? " • صورة توضيحية، مش صورة القطعة الفعلية" : " • Illustrative photo, not the actual piece") : ""}
              </span>
              <button ref={zoomCloseRef} type="button" className="btn btn-outline btn-sm" onClick={() => setZoomed(false)}
                aria-label={isAr ? `إغلاق تكبير صورة ${displayName}` : `Close zoomed image of ${displayName}`}>
                {isAr ? "إغلاق" : "Close"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
