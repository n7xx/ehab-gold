import Link from "next/link";
import { ProductImage as Image } from "./ProductImage";
import { CheckCircle2, Clock, Truck, AlertCircle } from "lucide-react";
import { ProductCardFloatActions, ProductCardQuickView } from "./ProductCardActions";
import { formatGrams, formatMarketTime, formatMoney, type Locale, type MarketCode } from "@/lib/format";
import type { CatalogItemView } from "@/lib/store-service";

/** EG-013: generic/category artwork must never pass as the actual piece. */
export function isIllustrativeImage(src: string) {
  return /cat-[a-z]+\.(svg|jpg|png)/i.test(src) || src.endsWith(".svg");
}

/** EG-028: keep pricing/demo annotations out of the display name; badges carry them. */
export function cleanDisplayName(name: string) {
  return name
    .replace(/\s*\([^)]*(?:سعر|شامل|مثال|تجريب|demo|all[- ]?inclusive|pricing)[^)]*\)/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** Arabic count grammar: 1 قطعة، 2 قطعتان، 3-10 قطع، 11+ قطعة. */
export function arabicPieceCount(n: number) {
  if (n === 1) return "قطعة واحدة";
  if (n === 2) return "قطعتان";
  if (n >= 3 && n <= 10) return `${n} قطع`;
  return `${n} قطعة`;
}
export function arabicDesignCount(n: number) {
  if (n === 1) return "تصميم واحد";
  if (n === 2) return "تصميمان";
  if (n >= 3 && n <= 10) return `${n} تصاميم`;
  return `${n} تصميمًا`;
}

export function ProductCard({
  item,
  marketCode,
  locale,
  exactMatchLabel,
}: {
  item: CatalogItemView;
  marketCode: MarketCode;
  locale: Locale;
  /** UX-011: when search matched a specific size/weight, the price shown is
      that exact variant's price, not a "from" price. */
  exactMatchLabel?: string;
}) {
  const isAr = locale === "ar";
  const base = `/${marketCode}/${locale}`;
  const displayName = cleanDisplayName(isAr ? item.nameAr : item.nameEn);
  const productHref = `${base}/products/${item.slug}?variantId=${encodeURIComponent(item.defaultVariantId)}`;
  const illustrative = isIllustrativeImage(item.imageUrl);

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

        <ProductCardFloatActions item={item} locale={locale} />

        <Link href={productHref} aria-label={displayName}>
          <Image src={item.imageUrl} alt={illustrative ? (isAr ? `صورة توضيحية: ${displayName}` : `Illustrative image: ${displayName}`) : displayName} width={800} height={1000} sizes="(max-width: 768px) 50vw, 25vw" />
        </Link>
        {illustrative && (
          <span className="badge badge-illustrative product-illustrative">
            {isAr ? "صورة توضيحية" : "Illustrative photo"}
          </span>
        )}
      </div>

      <div className="product-body">
        <div className="product-meta-line">
          <span>
            <bdi>{isAr ? `عيار ${item.karat}` : `${item.karat}K`}</bdi>
            {item.pieceCount > 1 && (
              <> • {isAr ? arabicPieceCount(item.pieceCount) : `${item.pieceCount} pcs`}</>
            )}
          </span>
          <bdi className="tabular">{formatGrams(item.billableMicroGrams, locale)}</bdi>
        </div>

        <Link href={productHref} className="product-title">
          {displayName}
        </Link>

        <div className="product-price">
          {item.rateStatus === "demo" ? (
            <span className="product-price-sub">{isAr ? "السعر عند تحديث السوق" : "Price when market updates"}</span>
          ) : (
            <bdi className="tabular">
              {item.hasMultipleVariants && !exactMatchLabel && (
                <span className="product-price-sub">{isAr ? "يبدأ من " : "From "}</span>
              )}
              {formatMoney(item.priceMinor, locale, item.currency)}
              {item.rateStatus === "stale" && (
                <span className="product-price-sub"> {isAr ? "• آخر سعر معروف" : "• last known"}</span>
              )}
            </bdi>
          )}
        </div>

        {exactMatchLabel && (
          <div className="product-price-note">{exactMatchLabel}</div>
        )}
        {item.rateStatus !== "demo" && item.rateTimestamp && (
          <div className="product-price-note">
            {item.rateStatus === "stale"
              ? isAr ? "آخر سعر معروف" : "Last known price"
              : isAr ? "سعر محدّث" : "Updated price"}
            {" • "}
            <bdi>{formatMarketTime(item.rateTimestamp, locale, "Africa/Cairo", false)}</bdi>
          </div>
        )}
        <ProductCardQuickView item={item} marketCode={marketCode} locale={locale} />
        <div className={`product-availability ${avail.cls}`}>
          {avail.icon}
          <span>{avail.text}</span>
        </div>
      </div>
    </article>
  );
}
