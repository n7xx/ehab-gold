"use client";
import { useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Heart, Scale, Eye } from "lucide-react";
import type { Locale, MarketCode } from "@/lib/format";
import type { CatalogItemView } from "@/lib/store-service";
import { useStore } from "./StoreProvider";
const QuickView = dynamic(() => import("./QuickView").then((m) => m.QuickView), { ssr: false });

export function ProductCardFloatActions({ item, locale }: { item: CatalogItemView; locale: Locale }) {
  const isAr = locale === "ar";
  const { isInWishlist, toggleWishlist, isCompared, toggleCompare } = useStore();
  const saved = isInWishlist(item.id, item.defaultVariantId);
  const compared = isCompared(item.id, item.defaultVariantId);
  return (
    <div className="product-float-actions">
      <button type="button" className={`float-icon-btn ${saved ? "active" : ""}`} aria-label={isAr ? `حفظ ${item.nameAr} في المفضلة` : `Save ${item.nameEn} to wishlist`} aria-pressed={saved}
        onClick={(e) => { e.preventDefault(); toggleWishlist({ productId: item.id, slug: item.slug, nameAr: item.nameAr, nameEn: item.nameEn, imageUrl: item.imageUrl, karat: item.karat, priceMinor: item.priceMinor, variantId: item.defaultVariantId, variantLabelAr: item.variantLabelAr, variantLabelEn: item.variantLabelEn, availabilityState: item.availabilityState }, isAr ? "المفضلة" : "Wishlist"); }}>
        <Heart size={15} fill={saved ? "currentColor" : "none"} />
      </button>
      <button type="button" className={`float-icon-btn ${compared ? "active" : ""}`} aria-label={isAr ? `مقارنة ${item.nameAr} — ${item.variantLabelAr}` : `Compare ${item.nameEn} — ${item.variantLabelEn}`} aria-pressed={compared}
        onClick={(e) => { e.preventDefault(); toggleCompare(item.id, isAr ? item.nameAr : item.nameEn, { variantId: item.defaultVariantId, variantLabelAr: item.variantLabelAr, variantLabelEn: item.variantLabelEn }); }}>
        <Scale size={15} />
      </button>
    </div>
  );
}

export function ProductCardQuickView({ item, marketCode, locale }: { item: CatalogItemView; marketCode: MarketCode; locale: Locale }) {
  const [qv, setQv] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const close = () => { setQv(false); triggerRef.current?.focus(); };
  return (
    <>
      <button ref={triggerRef} type="button" className="qv-open-btn" aria-haspopup="dialog" onClick={() => setQv(true)}>
        <Eye size={15} /> {locale === "ar" ? "عرض سريع" : "Quick view"}
      </button>
      {qv && <QuickView item={item} marketCode={marketCode} locale={locale} onClose={close} />}
    </>
  );
}
