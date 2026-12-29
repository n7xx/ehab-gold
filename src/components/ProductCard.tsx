"use client";

import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import dynamic from "next/dynamic";
import { Heart, Scale, CheckCircle2, Clock, Truck, AlertCircle, Eye } from "lucide-react";
const QuickView = dynamic(() => import("./QuickView").then((m) => m.QuickView), { ssr: false });
import { formatGrams, formatMoney, type Locale, type MarketCode } from "@/lib/format";
import type { CatalogItemView } from "@/lib/store-service";
import { useStore } from "./StoreProvider";

export function ProductCard({
  item,
  marketCode,
  locale,
}: {
  item: CatalogItemView;
  marketCode: MarketCode;
  locale: Locale;
}) {
  const isAr = locale === "ar";
  const base = `/${marketCode}/${locale}`;
  const { isInWishlist, toggleWishlist, compareIds, toggleCompare } = useStore();
  const [qv, setQv] = useState(false);
  const saved = isInWishlist(item.id);
  const compared = compareIds.includes(item.id);

  const avail = (() => {
    if (item.availabilityState === "in_stock") {
      return { cls: "in-stock", icon: <CheckCircle2 size={13} />, text: isAr ? "متاحة بالسيوف" : "In stock • El-Seyouf" };
    }
    if (item.availabilityState === "transfer") {
      return { cls: "transfer", icon: <Truck size={13} />, text: isAr ? "تُطلب بالنقل" : "Branch transfer" };
    }
    if (item.availabilityState === "made_to_order") {
      return { cls: "mto", icon: <Clock size={13} />, text: isAr ? "تصنيع حسب الطلب" : "Made to order" };
    }
    return { cls: "out", icon: <AlertCircle size={13} />, text: isAr ? "نفدت مؤقتًا" : "Out of stock" };
  })();

  return (
    <article className="product-card">
      <div className="product-media">
        <div className="product-badges">
          {item.isNew && <span className="badge badge-gold">{isAr ? "جديد" : "New"}</span>}
          {item.supplierAllInclusive && (
            <span className="badge badge-emerald">{isAr ? "سعر شامل" : "All-in"}</span>
          )}
          {item.isIndivisibleSet && (
            <span className="badge badge-neutral">{isAr ? "طقم كامل" : "Full Set"}</span>
          )}
        </div>

        <div className="product-float-actions">
          <button
            type="button"
            className={`float-icon-btn ${saved ? "active" : ""}`}
            aria-label={isAr ? "حفظ في المفضلة" : "Save to wishlist"}
            aria-pressed={saved}
            onClick={(e) => {
              e.preventDefault();
              toggleWishlist({
                productId: item.id,
                slug: item.slug,
                nameAr: item.nameAr,
                nameEn: item.nameEn,
                imageUrl: item.imageUrl,
                karat: item.karat,
                priceMinor: item.priceMinor,
              });
            }}
          >
            <Heart size={15} fill={saved ? "currentColor" : "none"} />
          </button>
          <button
            type="button"
            className={`float-icon-btn ${compared ? "active" : ""}`}
            aria-label={isAr ? "إضافة للمقارنة" : "Toggle compare"}
            aria-pressed={compared}
            onClick={(e) => {
              e.preventDefault();
              toggleCompare(item.id, isAr ? item.nameAr : item.nameEn);
            }}
          >
            <Scale size={15} />
          </button>
        </div>

        <Link href={`${base}/products/${item.slug}`} aria-label={isAr ? item.nameAr : item.nameEn}>
          <Image src={item.imageUrl} alt={isAr ? item.nameAr : item.nameEn}  width={800} height={1000} sizes="(max-width: 768px) 50vw, 25vw" />
        </Link>
      </div>

      <div className="product-body">
        <div className="product-meta-line">
          <span>
            <bdi>{isAr ? `عيار ${item.karat}` : `${item.karat}K`}</bdi>
            {item.pieceCount > 1 && (
              <> • {isAr ? `${item.pieceCount} قطع` : `${item.pieceCount} pcs`}</>
            )}
          </span>
          <bdi className="tabular">{formatGrams(item.billableMicroGrams, locale)}</bdi>
        </div>

        <Link href={`${base}/products/${item.slug}`} className="product-title">
          {isAr ? item.nameAr : item.nameEn}
        </Link>

        <div className="product-price">
          <bdi className="tabular">
            {item.hasMultipleVariants && (
              <span className="product-price-sub">{isAr ? "يبدأ من " : "From "}</span>
            )}
            {formatMoney(item.priceMinor, locale, item.currency)}
          </bdi>
        </div>

        <button type="button" className="qv-open-btn" onClick={() => setQv(true)}>
          <Eye size={15} /> {isAr ? "عرض سريع" : "Quick view"}
        </button>
        <div className={`product-availability ${avail.cls}`}>
          {avail.icon}
          <span>{avail.text}</span>
        </div>
      </div>
      {qv && <QuickView item={item} marketCode={marketCode} locale={locale} onClose={() => setQv(false)} />}
    </article>
  );
}
