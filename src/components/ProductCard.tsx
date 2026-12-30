import Link from "next/link";
import { ProductImage as Image } from "./ProductImage";
import { CheckCircle2, Clock, Truck, AlertCircle } from "lucide-react";
import { ProductCardFloatActions, ProductCardQuickView } from "./ProductCardActions";
import { formatGrams, formatMoney, type Locale, type MarketCode } from "@/lib/format";
import type { CatalogItemView } from "@/lib/store-service";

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
          {item.rateStatus === "demo" ? (
            <span className="product-price-sub">{isAr ? "السعر عند تحديث السوق" : "Price when market updates"}</span>
          ) : (
            <bdi className="tabular">
              {item.hasMultipleVariants && (
                <span className="product-price-sub">{isAr ? "يبدأ من " : "From "}</span>
              )}
              {formatMoney(item.priceMinor, locale, item.currency)}
              {item.rateStatus === "stale" && (
                <span className="product-price-sub"> {isAr ? "• آخر سعر معروف" : "• last known"}</span>
              )}
            </bdi>
          )}
        </div>

        <ProductCardQuickView item={item} marketCode={marketCode} locale={locale} />
        <div className={`product-availability ${avail.cls}`}>
          {avail.icon}
          <span>{avail.text}</span>
        </div>
      </div>
    </article>
  );
}
