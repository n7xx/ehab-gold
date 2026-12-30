"use client";

import React, { useEffect, useState } from "react";
import { ProductImage as Image } from "@/components/ProductImage";
import Link from "next/link";
import { Heart, Trash2 } from "lucide-react";
import { formatMoney, type Locale, type MarketCode } from "@/lib/format";
import { useStore } from "@/components/StoreProvider";

export default function WishlistPage({ params }: { params: Promise<{ market: string; locale: string }> }) {
  const [mCode, setMCode] = useState<MarketCode>("eg");
  const [locale, setLocale] = useState<Locale>("ar");
  const { wishlist, toggleWishlist } = useStore();

  useEffect(() => {
    params.then((p) => {
      setMCode(p.market === "sa" ? "sa" : "eg");
      setLocale(p.locale === "en" ? "en" : "ar");
    });
  }, [params]);

  const isAr = locale === "ar";
  const base = `/${mCode}/${locale}`;

  return (
    <div className="container section-tight">
      <div className="section-header">
        <div>
          <span className="eyebrow">{isAr ? "قوائم الحفظ" : "Saved Lists"}</span>
          <h1 className="section-title">{isAr ? "المفضلة وشبكتي" : "My Wishlist"}</h1>
        </div>
      </div>

      {wishlist.length === 0 ? (
        <div className="panel" style={{ textAlign: "center", padding: "48px 24px" }}>
          <Heart size={36} color="#79531D" style={{ margin: "0 auto 12px" }} />
          <p className="text-secondary">{isAr ? "لم تحفظي أي قطعة بعد. يعمل الحفظ بدون حساب." : "No saved pieces yet. Saving works without an account."}</p>
          <Link href={`${base}/shop`} className="btn btn-dark btn-sm">{isAr ? "استكشف الكتالوج" : "Explore Catalog"}</Link>
        </div>
      ) : (
        <div className="product-grid">
          {wishlist.map((it) => (
            <article key={it.productId} className="product-card">
              <div className="product-media">
                <Link href={`${base}/products/${it.slug}`}>
                  <Image src={it.imageUrl} alt={isAr ? it.nameAr : it.nameEn}  width={800} height={1000} sizes="(max-width: 768px) 100vw, 50vw" />
                </Link>
              </div>
              <div className="product-body">
                <span className="badge badge-gold" style={{ alignSelf: "flex-start" }}>{it.listName}</span>
                <Link href={`${base}/products/${it.slug}`} className="product-title">{isAr ? it.nameAr : it.nameEn}</Link>
                <div className="product-price tabular">{formatMoney(it.priceMinor, locale)}</div>
                <button
                  type="button"
                  className="btn btn-outline btn-sm mt-2"
                  onClick={() => toggleWishlist(it)}
                >
                  <Trash2 size={14} /> {isAr ? "إزالة" : "Remove"}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
