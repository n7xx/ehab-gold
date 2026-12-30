"use client";

import React, { useEffect, useState } from "react";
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
  const [removed, setRemoved] = useState<{ item: ReturnType<typeof useStore>["wishlist"][number]; index: number } | null>(null);
  const { wishlist, toggleWishlist, restoreWishlist } = useStore();
  // UX-017/085: current price/availability revalidated on open; the saved
  // price stays labelled as the price at save time.
  const [current, setCurrent] = useState<Record<string, { priceMinor: number; availabilityState: string; labelAr: string; labelEn: string }>>({});
  useEffect(() => {
    let cancelled = false;
    Promise.all(
      wishlist.map(async (it) => {
        try {
          const r = await fetch(`/api/v1/products/${encodeURIComponent(it.productId)}`, { cache: "no-store" });
          if (!r.ok) return null;
          const d = await r.json();
          const v = d.variants?.find((x: { id: string }) => x.id === it.variantId)
            ?? d.variants?.find((x: { availabilityState: string }) => x.availabilityState === "in_stock")
            ?? d.variants?.[0];
          return v ? [it.productId + (it.variantId ?? ""), { priceMinor: v.priceMinor, availabilityState: v.availabilityState, labelAr: v.labelAr, labelEn: v.labelEn }] as const : null;
        } catch { return null; }
      })
    ).then((rows) => {
      if (cancelled) return;
      setCurrent(Object.fromEntries(rows.filter(Boolean) as Array<readonly [string, { priceMinor: number; availabilityState: string; labelAr: string; labelEn: string }]>));
    });
    return () => { cancelled = true; };
    // Revalidate when the saved set changes, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wishlist.map((w) => w.productId + (w.variantId ?? "")).join(",")]);

  useEffect(() => {
    params.then((p) => {
      setMCode("eg"); // Egypt only
      setLocale(p.locale === "en" ? "en" : "ar");
    });
  }, [params]);

  const isAr = locale === "ar";
  const base = `/${mCode}/${locale}`;

  /* UX-085: saved pieces and bridal compositions are separate stores.
     Saving one piece must never raise the bridal-plan count, whatever the
     piece is called or whichever legacy list name it was stored under.
     Bridal plans are built/saved in the builder, so this tab lists none. */
  const savedPieces = wishlist;
  const bridalPieces: typeof wishlist = [];
  const visible = tab === "saved" ? savedPieces : bridalPieces;

  const removeWithUndo = (item: (typeof wishlist)[number]) => {
    setRemoved({ item, index: wishlist.indexOf(item) });
    toggleWishlist(item, item.listName);
  };
  const undoRemove = () => {
    if (!removed) return;
    // Exact record back: same savedAt, same position (UX-085).
    restoreWishlist(removed.item, removed.index);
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
              ? `تمت إزالة «${cleanDisplayName(removed.item.nameAr)}» من المحفوظة.`
              : `Removed “${cleanDisplayName(removed.item.nameEn)}” from saved pieces.`}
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
            const cur = current[it.productId + (it.variantId ?? "")];
            const availability = cur?.availabilityState ?? it.availabilityState;
            const soldOut = availability === "out_of_stock";
            const variantLabel = isAr
              ? it.variantLabelAr ?? cur?.labelAr
              : it.variantLabelEn ?? cur?.labelEn;
            const productHref = `${base}/products/${it.slug}${it.variantId ? `?variantId=${encodeURIComponent(it.variantId)}` : ""}`;
            return (
              <article key={it.productId + (it.variantId ?? "")} className="product-card">
                <div className="product-media">
                  <Link href={productHref} aria-label={name}>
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
                    <span>{isAr ? "قطعة محفوظة" : "Saved piece"}{variantLabel ? ` • ${variantLabel}` : it.variantId ? "" : isAr ? " • تصميم (بدون متغير محدد)" : " • design (no exact variant)"}</span>
                    <bdi>{it.karat}K</bdi>
                  </div>
                  {soldOut && (
                    <span className="badge badge-neutral" role="status">
                      {isAr ? "نفدت مؤقتًا — افتحي القطعة لطلب تنبيه توفر" : "Temporarily sold out — open the piece to request an alert"}
                    </span>
                  )}
                  {availability === "transfer" && (
                    <span className="badge badge-neutral" role="status">
                      {isAr ? "تُطلب بالنقل بعد التأكيد" : "Branch transfer after confirmation"}
                    </span>
                  )}
                  <Link href={productHref} className="product-title">
                    {name}
                  </Link>
                  <div className="product-price tabular">
                    <bdi>{formatMoney(cur?.priceMinor ?? it.priceMinor, locale)}</bdi>
                    {cur && cur.priceMinor !== it.priceMinor && (
                      <span className="product-price-sub">
                        {isAr ? ` • كان ${formatMoney(it.priceMinor, locale)} وقت الحفظ` : ` • was ${formatMoney(it.priceMinor, locale)} at save time`}
                      </span>
                    )}
                  </div>
                  <div className="product-price-note">
                    {cur
                      ? isAr ? "السعر الحالي بعد إعادة التحقق" : "Current price after revalidation"
                      : isAr ? "سعر وقت الحفظ — يتأكد بسعر السوق عند الفتح" : "Price at save time — confirmed live on open"}
                    {it.savedAt ? ` • ${new Date(it.savedAt).toLocaleString(isAr ? "ar-EG" : "en-GB", { timeZone: "Africa/Cairo" })}` : ""}
                  </div>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm mt-2"
                    style={{ minHeight: 44 }}
                    aria-label={isAr ? `إزالة ${name}${variantLabel ? ` (${variantLabel})` : ""} من المحفوظة` : `Remove ${name}${variantLabel ? ` (${variantLabel})` : ""} from saved`}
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
