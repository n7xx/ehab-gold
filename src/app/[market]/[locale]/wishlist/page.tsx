"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ProductImage as Image } from "@/components/ProductImage";
import Link from "next/link";
import { Heart, Sparkles, Trash2, Undo2 } from "lucide-react";
import { formatMoney, type Locale, type MarketCode } from "@/lib/format";
import { useStore } from "@/components/StoreProvider";
import { cleanDisplayName, isIllustrativeImage } from "@/components/ProductCard";

type WishlistTab = "saved" | "bridal";

export default function WishlistPage({ params }: { params: Promise<{ market: string; locale: string }> }) {
  const [mCode, setMCode] = useState<MarketCode>("eg");
  const [locale, setLocale] = useState<Locale>("ar");
  const [tab, setTab] = useState<WishlistTab>("saved");
  const [removed, setRemoved] = useState<ReturnType<typeof useStore>["wishlist"][number] | null>(null);
  const { wishlist, toggleWishlist } = useStore();

  useEffect(() => {
    params.then((p) => {
      setMCode("eg"); // Egypt only
      setLocale(p.locale === "en" ? "en" : "ar");
    });
  }, [params]);

  const isAr = locale === "ar";
  const base = `/${mCode}/${locale}`;

  /* EG-031: heart-saved pieces are "saved pieces" even if an older build
     stored them under the shabka list name. Bridal plans live in the builder. */
  const savedPieces = wishlist;
  const bridalPieces = useMemo(
    () =>
      wishlist.filter(
        (it) =>
          /طقم|شبكة|set|bridal/i.test(`${it.nameAr} ${it.nameEn}`) &&
          /شبك|shabka|bridal/i.test(it.listName)
      ),
    [wishlist]
  );
  const visible = tab === "saved" ? savedPieces : bridalPieces;

  const removeWithUndo = (item: (typeof wishlist)[number]) => {
    setRemoved(item);
    toggleWishlist(item, item.listName);
  };
  const undoRemove = () => {
    if (!removed) return;
    toggleWishlist(removed, removed.listName);
    setRemoved(null);
  };

  return (
    <div className="container section-tight">
      <div className="section-header">
        <div>
          <span className="eyebrow">{isAr ? "قوائم الحفظ" : "Saved Lists"}</span>
          <h1 className="section-title">{isAr ? "المفضلة وشبكتي" : "Wishlist & My Shabka"}</h1>
          <p className="section-subtitle text-sm">
            {isAr
              ? "الحفظ يعمل بدون حساب، والأسعار تتحرك مع السوق فتتأكد عند فتح القطعة."
              : "Saving works without an account; prices move with the market and confirm on the piece page."}
          </p>
        </div>
      </div>

      <div className="wishlist-tabs" role="tablist" aria-label={isAr ? "قوائم الحفظ" : "Saved lists"}>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "saved"}
          className="wishlist-tab"
          onClick={() => setTab("saved")}
        >
          <Heart size={16} aria-hidden="true" />
          {isAr ? "القطع المحفوظة" : "Saved pieces"}
          <span className="wishlist-tab-count tabular">{savedPieces.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "bridal"}
          className="wishlist-tab"
          onClick={() => setTab("bridal")}
        >
          <Sparkles size={16} aria-hidden="true" />
          {isAr ? "تشكيلات الشبكة" : "Bridal plans"}
          <span className="wishlist-tab-count tabular">{bridalPieces.length}</span>
        </button>
      </div>

      {removed && (
        <div className="wishlist-undo" role="status">
          <span>
            {isAr
              ? `تمت إزالة «${cleanDisplayName(removed.nameAr)}» من المحفوظة.`
              : `Removed “${cleanDisplayName(removed.nameEn)}” from saved pieces.`}
          </span>
          <button type="button" className="btn btn-outline btn-sm" onClick={undoRemove}>
            <Undo2 size={15} aria-hidden="true" />
            {isAr ? "تراجع" : "Undo"}
          </button>
        </div>
      )}

      {visible.length === 0 ? (
        <div className="panel wishlist-empty">
          {tab === "saved" ? (
            <>
              <Heart size={36} color="#715325" style={{ margin: "0 auto 12px" }} aria-hidden="true" />
              <h2 className="mb-2">{isAr ? "لا قطع محفوظة بعد" : "No saved pieces yet"}</h2>
              <p className="text-secondary">
                {isAr
                  ? "اضغطي قلب أي قطعة في الكتالوج وستظهر هنا، بدون تسجيل إجباري."
                  : "Tap the heart on any catalog piece and it will appear here, no forced sign-up."}
              </p>
              <Link href={`${base}/shop`} className="btn btn-dark btn-sm">
                {isAr ? "استكشف الكتالوج" : "Explore Catalog"}
              </Link>
            </>
          ) : (
            <>
              <Sparkles size={36} color="#715325" style={{ margin: "0 auto 12px" }} aria-hidden="true" />
              <h2 className="mb-2">{isAr ? "لا تشكيلات شبكة محفوظة هنا" : "No bridal plans saved here"}</h2>
              <p className="text-secondary">
                {isAr
                  ? "تشكيلات الشبكة تُبنى وتُحفظ داخل منشئ الشبكة حسب ميزانيتك، منفصلة عن القطع المحفوظة بالقلب."
                  : "Bridal plans are built and saved inside the bridal builder, separate from heart-saved pieces."}
              </p>
              <Link href={`${base}/bridal/builder`} className="btn btn-primary btn-sm">
                {isAr ? "كوّني شبكتك" : "Build your shabka"}
              </Link>
            </>
          )}
        </div>
      ) : (
        <div className="product-grid" role="tabpanel">
          {visible.map((it) => {
            const name = cleanDisplayName(isAr ? it.nameAr : it.nameEn);
            const illustrative = isIllustrativeImage(it.imageUrl);
            return (
              <article key={it.productId} className="product-card">
                <div className="product-media">
                  <Link href={`${base}/products/${it.slug}`} aria-label={name}>
                    <Image
                      src={it.imageUrl}
                      alt={illustrative ? (isAr ? `صورة توضيحية: ${name}` : `Illustrative image: ${name}`) : name}
                      width={800}
                      height={1000}
                      sizes="(max-width: 768px) 50vw, 25vw"
                    />
                  </Link>
                  {illustrative && (
                    <span className="badge badge-illustrative product-illustrative">
                      {isAr ? "صورة توضيحية" : "Illustrative photo"}
                    </span>
                  )}
                </div>
                <div className="product-body">
                  <div className="product-meta-line">
                    <span>{isAr ? "قطعة محفوظة" : "Saved piece"}</span>
                    <bdi>{it.karat}K</bdi>
                  </div>
                  <Link href={`${base}/products/${it.slug}`} className="product-title">
                    {name}
                  </Link>
                  <div className="product-price tabular">
                    <bdi>{formatMoney(it.priceMinor, locale)}</bdi>
                  </div>
                  <div className="product-price-note">
                    {isAr ? "سعر وقت الحفظ — يتأكد بسعر السوق عند الفتح" : "Price at save time — confirmed live on open"}
                    {it.savedAt ? ` • ${new Date(it.savedAt).toLocaleString(isAr ? "ar-EG" : "en-GB", { timeZone: "Africa/Cairo" })}` : ""}
                  </div>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm mt-2"
                    aria-label={isAr ? `إزالة ${name} من المحفوظة` : `Remove ${name} from saved`}
                    onClick={() => removeWithUndo(it)}
                  >
                    <Trash2 size={14} aria-hidden="true" /> {isAr ? "إزالة" : "Remove"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
