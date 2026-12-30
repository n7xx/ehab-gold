"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { ProductImage as Image } from "./ProductImage";
import { useRouter } from "next/navigation";
import { X, Heart, ShoppingBag, ArrowLeft, ArrowRight } from "lucide-react";
import { formatGrams, formatMoney, type Locale, type MarketCode } from "@/lib/format";
import type { CatalogItemView } from "@/lib/store-service";
import { useStore } from "./StoreProvider";

type Variant = {
  id: string; labelAr: string; labelEn: string; sizeValue: number | null;
  karat: number; priceMinor: number; billableMicroGrams: number;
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
  const closeRef = useRef<HTMLButtonElement>(null);
  const saved = isInWishlist(item.id);
  const active = variants[sel];
  const price = active?.priceMinor ?? item.priceMinor;

  useEffect(() => {
    const y = window.scrollY;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    let alive = true;
    fetch(`/api/v1/products/${item.slug}?market=${marketCode}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (alive && d?.variants) setVariants(d.variants); })
      .catch(() => {});
    return () => {
      alive = false;
      document.body.style.overflow = "";
      window.scrollTo(0, y);
      document.removeEventListener("keydown", onKey);
    };
  }, [item.slug, marketCode, onClose]);

  const add = useCallback(async (buyNow: boolean) => {
    if (!active || busy) return;
    if (buyNow) {
      const sp = new URLSearchParams({ buyNow: item.id, variantId: active.id, qty: "1", ...(active.unitId ? { unitId: active.unitId } : {}) });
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
          <Image src={active?.imageUrl || item.imageUrl} alt={isAr ? item.nameAr : item.nameEn} width={800} height={1000} sizes="(max-width: 768px) 100vw, 480px" />
        </div>
        <div className="qv-body">
          <span className="eyebrow">{isAr ? `عيار ${active?.karat ?? item.karat}` : `${active?.karat ?? item.karat}K`} • <bdi className="tabular">{formatGrams(active?.billableMicroGrams ?? item.billableMicroGrams, locale)}</bdi></span>
          <h2 className="qv-title">{isAr ? item.nameAr : item.nameEn}</h2>
          <div className="qv-price">{item.rateStatus === "demo" ? (isAr ? "السعر عند تحديث السوق" : "Price when market updates") : <bdi className="tabular">{formatMoney(price, locale, item.currency)}</bdi>}</div>
          {variants.length > 1 && (
            <div className="qv-sizes" role="radiogroup" aria-label={isAr ? "المقاس" : "Size"}>
              {variants.map((v, i) => (
                <button key={v.id} type="button" role="radio" aria-checked={i === sel}
                  className={`qv-size ${i === sel ? "active" : ""}`} onClick={() => setSel(i)}>
                  {isAr ? v.labelAr : v.labelEn}
                </button>
              ))}
            </div>
          )}
          <div className="qv-actions">
            <button type="button" className="btn btn-primary btn-lg" disabled={busy || !active} onClick={() => add(false)}>
              <ShoppingBag size={18} /> {isAr ? "أضيفي للسلة" : "Add to Bag"}
            </button>
            <button type="button" className="btn btn-dark btn-lg" disabled={busy || !active} onClick={() => add(true)}>
              {isAr ? "اشتري الآن" : "Buy Now"}
            </button>
            <button type="button" className="btn btn-outline btn-lg" aria-pressed={saved}
              onClick={() => toggleWishlist({ productId: item.id, slug: item.slug, nameAr: item.nameAr, nameEn: item.nameEn, imageUrl: item.imageUrl, karat: item.karat, priceMinor: item.priceMinor })}>
              <Heart size={18} fill={saved ? "currentColor" : "none"} /> {isAr ? "المفضلة" : "Wishlist"}
            </button>
          </div>
          <Link href={`${base}/products/${item.slug}`} className="btn-link qv-full">
            {isAr ? "كل التفاصيل" : "Full details"} {isAr ? <ArrowLeft size={15} /> : <ArrowRight size={15} />}
          </Link>
        </div>
      </div>
    </div>
  , document.body);
}
