"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { ProductImage as Image } from "./ProductImage";
import { useRouter } from "next/navigation";
import { X, Heart, ShoppingBag, ArrowLeft, ArrowRight } from "lucide-react";
import { formatGrams, formatMarketTime, formatMoney, type Locale, type MarketCode } from "@/lib/format";
import { cleanDisplayName, isIllustrativeImage } from "./ProductCard";
import type { CatalogItemView } from "@/lib/store-service";
import { useStore } from "./StoreProvider";

type Variant = {
  id: string; labelAr: string; labelEn: string; sizeValue: number | null;
  karat: number; priceMinor: number; billableMicroGrams: number;
  grossMicroGrams?: number; nonGoldMicroGrams?: number;
  availabilityState?: string; branchNameAr?: string; branchNameEn?: string;
  unitId?: string | null; available?: boolean; imageUrl?: string | null;
};

export function QuickView({ item, marketCode, locale, onClose }: {
  item: CatalogItemView; marketCode: MarketCode; locale: Locale; onClose: () => void;
}) {
  const isAr = locale === "ar";
  const base = `/${marketCode}/${locale}`;
  const router = useRouter();
  const { isInWishlist, toggleWishlist, refreshCart, openCart, toast } = useStore();
  const [variants, setVariants] = useState<Variant[]>([]);
  const [sel, setSel] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const closeRef = useRef<HTMLButtonElement>(null);
  const saved = isInWishlist(item.id);
  const active = variants[sel];
  const price = active?.priceMinor ?? item.priceMinor;
  const displayName = cleanDisplayName(isAr ? item.nameAr : item.nameEn);
  const illustrative = isIllustrativeImage(active?.imageUrl || item.imageUrl);
  const activeUnavailable = active?.availabilityState === "out_of_stock";

  const navigatingRef = useRef(false);
  useEffect(() => {
    const y = window.scrollY;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    let alive = true;
    fetch(`/api/v1/products/${item.slug}?market=${marketCode}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive) return;
        if (d?.variants?.length) { setVariants(d.variants); setLoadState("ready"); }
        else setLoadState("error");
      })
      .catch(() => { if (alive) setLoadState("error"); });
    return () => {
      alive = false;
      document.body.style.overflow = "";
      if (!navigatingRef.current) window.scrollTo(0, y);
      document.removeEventListener("keydown", onKey);
    };
  }, [item.slug, marketCode, onClose]);

  const add = useCallback(async (buyNow: boolean) => {
    if (!active || busy) return;
    if (buyNow) {
      const sp = new URLSearchParams({ buyNow: item.id, variantId: active.id, qty: "1", ...(active.unitId ? { unitId: active.unitId } : {}) });
      navigatingRef.current = true;
      onClose();
      router.push(`${base}/checkout?${sp.toString()}`);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/v1/cart", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: item.id, variantId: active.id, unitId: active.unitId, quantity: 1, options: {} }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) toast(isAr ? json.messageAr || "تعذرت الإضافة" : json.messageEn || "Could not add", "warning");
      else { await refreshCart(); onClose(); openCart(); }
    } finally { setBusy(false); }
  }, [active, busy, item.id, base, router, onClose, refreshCart, openCart, toast, isAr]);

  return createPortal(
    <div className="qv-backdrop" role="dialog" aria-modal="true" aria-label={isAr ? item.nameAr : item.nameEn} onClick={onClose}>
      <div className="qv-sheet" onClick={(e) => e.stopPropagation()}>
        <button ref={closeRef} type="button" className="qv-close" onClick={onClose} aria-label={isAr ? "إغلاق" : "Close"}>
          <X size={20} />
        </button>
        <div className="qv-media">
          <Image src={active?.imageUrl || item.imageUrl} alt={illustrative ? (isAr ? `صورة توضيحية: ${displayName}` : `Illustrative image: ${displayName}`) : displayName} width={800} height={1000} sizes="(max-width: 768px) 100vw, 480px" />
          {illustrative && (
            <span className="badge badge-illustrative product-illustrative">
              {isAr ? "صورة توضيحية" : "Illustrative photo"}
            </span>
          )}
        </div>
        <div className="qv-body">
          <span className="eyebrow">{isAr ? `عيار ${active?.karat ?? item.karat}` : `${active?.karat ?? item.karat}K`} • <bdi className="tabular">{formatGrams(active?.billableMicroGrams ?? item.billableMicroGrams, locale)}</bdi></span>
          <h2 className="qv-title">{displayName}</h2>
          <div className="qv-price" aria-live="polite">{item.rateStatus === "demo" ? (isAr ? "السعر عند تحديث السوق" : "Price when market updates") : <bdi className="tabular">{formatMoney(price, locale, item.currency)}</bdi>}</div>
          {item.rateStatus !== "demo" && item.rateTimestamp && (
            <div className="qv-price-note">
              {item.rateStatus === "stale" ? (isAr ? "آخر سعر معروف" : "Last known price") : (isAr ? "سعر محدّث" : "Updated price")}
              {" • "}<bdi>{formatMarketTime(item.rateTimestamp, locale, "Africa/Cairo", false)}</bdi>
              {isAr ? " بتوقيت القاهرة • شامل المصنعية" : " Cairo time • workmanship included"}
            </div>
          )}
          <div className="qv-facts">
            <div className="qv-fact">
              <span>{isAr ? "الوزن الإجمالي" : "Gross weight"}</span>
              <strong className="tabular"><bdi>{formatGrams(active?.grossMicroGrams ?? item.grossMicroGrams, locale)}</bdi></strong>
            </div>
            <div className="qv-fact">
              <span>{isAr ? "وزن الذهب الصافي" : "Net gold weight"}</span>
              <strong className="tabular"><bdi>{formatGrams(active?.billableMicroGrams ?? item.billableMicroGrams, locale)}</bdi></strong>
            </div>
            <div className="qv-fact">
              <span>{isAr ? "التوفر" : "Availability"}</span>
              <strong>{active ? (isAr ? active.branchNameAr : active.branchNameEn) : (isAr ? item.branchNameAr : item.branchNameEn)}</strong>
            </div>
            <div className="qv-fact">
              <span>{isAr ? "العيار" : "Karat"}</span>
              <strong><bdi>{active?.karat ?? item.karat}K</bdi></strong>
            </div>
          </div>
          {loadState === "loading" && (
            <div className="qv-loading" aria-busy="true" aria-label={isAr ? "جار تحميل المقاسات" : "Loading sizes"}>
              <div className="skeleton skeleton-line short" />
              <div className="skeleton skeleton-line" />
            </div>
          )}
          {loadState === "error" && (
            <div className="callout callout-warning" role="alert">
              {isAr
                ? "تعذّر تحميل المقاسات هنا. افتحي كل التفاصيل لاختيار المقاس وإتمام الشراء."
                : "Sizes could not load here. Open full details to choose a size."}
            </div>
          )}
          {variants.length > 1 && (
            <>
              <span className="field-label">{isAr ? "اختاري المقاس واللون" : "Choose size & color"}</span>
              <div className="qv-sizes" role="radiogroup" aria-label={isAr ? "المقاس واللون" : "Size and color"}>
                {variants.map((v, i) => {
                  const unavailable = v.availabilityState === "out_of_stock";
                  return (
                    <button key={v.id} type="button" role="radio" aria-checked={i === sel}
                      disabled={unavailable}
                      aria-label={unavailable ? `${isAr ? v.labelAr : v.labelEn} — ${isAr ? "غير متاح" : "unavailable"}` : undefined}
                      className={`qv-size ${i === sel ? "active" : ""}`} onClick={() => setSel(i)}>
                      {isAr ? v.labelAr : v.labelEn}
                      {unavailable ? (isAr ? " • نفد" : " • out") : ""}
                    </button>
                  );
                })}
              </div>
            </>
          )}
          <div className="qv-actions">
            <button type="button" className="btn btn-primary btn-lg" aria-busy={busy}
              disabled={busy || !active || activeUnavailable} onClick={() => add(false)}>
              <ShoppingBag size={18} />
              {activeUnavailable ? (isAr ? "المقاس المختار غير متاح" : "Selected size unavailable") : (isAr ? "أضيفي للسلة" : "Add to Bag")}
            </button>
            <div className="qv-actions-row">
              <button type="button" className="btn btn-outline" disabled={busy || !active || activeUnavailable} onClick={() => add(true)}>
                {isAr ? "اشتري الآن" : "Buy Now"}
              </button>
              <button type="button" className="btn btn-outline" aria-pressed={saved}
                onClick={() => toggleWishlist({ productId: item.id, slug: item.slug, nameAr: item.nameAr, nameEn: item.nameEn, imageUrl: item.imageUrl, karat: item.karat, priceMinor: item.priceMinor }, isAr ? "المفضلة" : "Wishlist")}>
                <Heart size={18} fill={saved ? "currentColor" : "none"} /> {saved ? (isAr ? "محفوظة" : "Saved") : (isAr ? "المفضلة" : "Wishlist")}
              </button>
            </div>
          </div>
          <Link href={`${base}/products/${item.slug}`} className="btn-link qv-full" onClick={() => { navigatingRef.current = true; }}>
            {isAr ? "كل التفاصيل" : "Full details"} {isAr ? <ArrowLeft size={15} /> : <ArrowRight size={15} />}
          </Link>
        </div>
      </div>
    </div>
  , document.body);
}
