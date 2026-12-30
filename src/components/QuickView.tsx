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
import { availabilityBlockReason, isPurchasableAvailability, validatePairCustomization } from "@/lib/ux-integrity";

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
  const backdropRef = useRef<HTMLDivElement>(null);
  const active = variants[sel];
  const saved = isInWishlist(item.id, active?.id ?? item.defaultVariantId);
  const price = active?.priceMinor ?? item.priceMinor;
  const displayName = cleanDisplayName(isAr ? item.nameAr : item.nameEn);
  const illustrative = isIllustrativeImage(active?.imageUrl || item.imageUrl);
  const activeUnavailable = Boolean(active) && !isPurchasableAvailability(active?.availabilityState);
  const blockReason = active ? availabilityBlockReason(active.availabilityState, locale) : null;
  const [sizeHis, setSizeHis] = useState("20");
  const [sizeHer, setSizeHer] = useState("15");
  const [engraveHis, setEngraveHis] = useState("");
  const [engraveHer, setEngraveHer] = useState("");
  const [pairTouched, setPairTouched] = useState(false);
  const pair = item.isPairBands ? validatePairCustomization({ sizeHis, sizeHer, engraveHis, engraveHer }) : null;
  const pairInvalid = Boolean(pair && !pair.ok);

  const navigatingRef = useRef(false);
  useEffect(() => {
    const y = window.scrollY;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    // UX-067/077: trap Tab inside the dialog and make the page behind inert,
    // including while sizes are loading or after they enable/disable.
    const backdrop = backdropRef.current;
    const inerted: HTMLElement[] = [];
    if (backdrop) {
      for (const el of Array.from(document.body.children)) {
        if (el !== backdrop && el instanceof HTMLElement && !el.hasAttribute("inert")) {
          el.setAttribute("inert", "");
          inerted.push(el);
        }
      }
    }
    const focusables = () =>
      backdrop
        ? Array.from(
            backdrop.querySelectorAll<HTMLElement>(
              'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
            )
          ).filter((el) => el.offsetParent !== null || el === document.activeElement)
        : [];
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { onClose(); return; }
      if (e.key !== "Tab") return;
      const items = focusables();
      if (!items.length) { e.preventDefault(); closeRef.current?.focus(); return; }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !backdrop?.contains(active))) {
        e.preventDefault(); last.focus();
      } else if (!e.shiftKey && (active === last || !backdrop?.contains(active))) {
        e.preventDefault(); first.focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    let alive = true;
    fetch(`/api/v1/products/${item.slug}?market=${marketCode}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive) return;
        if (d?.variants?.length) {
          setVariants(d.variants);
          const idx = d.variants.findIndex((v: Variant) => v.id === item.defaultVariantId);
          setSel(idx >= 0 ? idx : 0);
          setLoadState("ready");
        }
        else setLoadState("error");
      })
      .catch(() => { if (alive) setLoadState("error"); });
    return () => {
      alive = false;
      document.body.style.overflow = "";
      for (const el of inerted) el.removeAttribute("inert");
      if (!navigatingRef.current) {
        window.scrollTo(0, y);
        if (opener && opener.isConnected) opener.focus();
      }
      document.removeEventListener("keydown", onKey, true);
    };
  }, [item.slug, item.defaultVariantId, marketCode, onClose]);

  const add = useCallback(async (buyNow: boolean) => {
    if (!active || busy || !isPurchasableAvailability(active.availabilityState)) return;
    if (pairInvalid) { setPairTouched(true); return; }
    const options = pair?.ok ? { ...pair.value } : {};
    if (buyNow && !item.isPairBands) {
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
        body: JSON.stringify({ productId: item.id, variantId: active.id, unitId: active.unitId, quantity: 1, options }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) toast(isAr ? json.messageAr || "تعذرت الإضافة" : json.messageEn || "Could not add", "warning");
      else if (buyNow) {
        // Pair sizes/engraving travel in the server cart, never in a URL.
        await refreshCart();
        navigatingRef.current = true;
        onClose();
        router.push(`${base}/checkout`);
      } else { await refreshCart(); onClose(); openCart(); }
    } finally { setBusy(false); }
  }, [active, busy, pair, pairInvalid, item.id, item.isPairBands, base, router, onClose, refreshCart, openCart, toast, isAr]);

  return createPortal(
    <div ref={backdropRef} className="qv-backdrop" role="dialog" aria-modal="true" aria-label={isAr ? item.nameAr : item.nameEn} onClick={onClose}>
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
                  const unavailable = !isPurchasableAvailability(v.availabilityState);
                  return (
                    <button key={v.id} type="button" role="radio" aria-checked={i === sel}
                      aria-label={unavailable ? `${isAr ? v.labelAr : v.labelEn} — ${v.availabilityState === "transfer" ? (isAr ? "يحتاج تأكيد نقل" : "transfer confirmation required") : (isAr ? "غير متاح" : "unavailable")}` : undefined}
                      className={`qv-size ${i === sel ? "active" : ""}`} onClick={() => setSel(i)}>
                      {isAr ? v.labelAr : v.labelEn}
                      {v.availabilityState === "transfer" ? (isAr ? " • نقل" : " • transfer") : unavailable ? (isAr ? " • نفد" : " • out") : ""}
                    </button>
                  );
                })}
              </div>
            </>
          )}
          {item.isPairBands && (
            <div className="panel-ivory mb-4">
              <div className="font-semibold text-sm mb-3">{isAr ? "مقاسان ونقشان مستقلان للدبلتين:" : "Independent sizes & engraving:"}</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div className="field">
                  <label className="field-label text-xs" htmlFor="qv-size-his">{isAr ? "مقاس الدبلة الأولى" : "Band 1 size"}</label>
                  <input id="qv-size-his" className="input tabular" inputMode="decimal" value={sizeHis} aria-invalid={Boolean(pairTouched && pair && !pair.ok && pair.field === "sizeHis")} onChange={(e) => setSizeHis(e.target.value)} />
                </div>
                <div className="field">
                  <label className="field-label text-xs" htmlFor="qv-size-her">{isAr ? "مقاس الدبلة الثانية" : "Band 2 size"}</label>
                  <input id="qv-size-her" className="input tabular" inputMode="decimal" value={sizeHer} aria-invalid={Boolean(pairTouched && pair && !pair.ok && pair.field === "sizeHer")} onChange={(e) => setSizeHer(e.target.value)} />
                </div>
                <div className="field">
                  <label className="field-label text-xs" htmlFor="qv-engrave-his">{isAr ? "نقش الأولى (اختياري)" : "Engraving 1"}</label>
                  <input id="qv-engrave-his" className="input" maxLength={32} value={engraveHis} onChange={(e) => setEngraveHis(e.target.value)} />
                </div>
                <div className="field">
                  <label className="field-label text-xs" htmlFor="qv-engrave-her">{isAr ? "نقش الثانية (اختياري)" : "Engraving 2"}</label>
                  <input id="qv-engrave-her" className="input" maxLength={32} value={engraveHer} onChange={(e) => setEngraveHer(e.target.value)} />
                </div>
              </div>
              <p className="text-xs text-muted mt-2">{isAr ? "المقاس برقم صحيح أو نص مقاس بين 14 و22، أو احجز قياسًا في الفرع لو مش متأكد." : "Whole or half sizes 14–22, or book a branch fitting if unsure."}</p>
              {pairTouched && pair && !pair.ok && <p className="field-error" role="alert">{isAr ? pair.messageAr : pair.messageEn}</p>}
            </div>
          )}
          {blockReason && (
            <div className="callout callout-warning" role="status"><span>{blockReason}</span></div>
          )}
          <div className="qv-actions">
            <button type="button" className="btn btn-primary btn-lg" aria-busy={busy}
              disabled={busy || !active || activeUnavailable || (pairTouched && pairInvalid)} onClick={() => add(false)}>
              <ShoppingBag size={18} />
              {active?.availabilityState === "transfer" ? (isAr ? "يحتاج تأكيد نقل" : "Transfer confirmation required") : activeUnavailable ? (isAr ? "المقاس المختار غير متاح" : "Selected size unavailable") : (isAr ? "أضيفي للسلة" : "Add to Bag")}
            </button>
            <div className="qv-actions-row">
              <button type="button" className="btn btn-outline" disabled={busy || !active || activeUnavailable || (pairTouched && pairInvalid)} onClick={() => add(true)}>
                {isAr ? "اشتري الآن" : "Buy Now"}
              </button>
              <button type="button" className="btn btn-outline" aria-pressed={saved}
                onClick={() => toggleWishlist({ productId: item.id, slug: item.slug, nameAr: item.nameAr, nameEn: item.nameEn, imageUrl: active?.imageUrl || item.imageUrl, karat: active?.karat ?? item.karat, priceMinor: price, variantId: active?.id ?? item.defaultVariantId, variantLabelAr: active?.labelAr, variantLabelEn: active?.labelEn, availabilityState: active?.availabilityState ?? item.availabilityState }, isAr ? "المفضلة" : "Wishlist")}>
                <Heart size={18} fill={saved ? "currentColor" : "none"} /> {saved ? (isAr ? "محفوظة" : "Saved") : (isAr ? "المفضلة" : "Wishlist")}
              </button>
            </div>
          </div>
          <Link href={`${base}/products/${item.slug}?variantId=${encodeURIComponent(active?.id ?? item.defaultVariantId)}`} className="btn-link qv-full" onClick={() => { navigatingRef.current = true; }}>
            {isAr ? "كل التفاصيل" : "Full details"} {isAr ? <ArrowLeft size={15} /> : <ArrowRight size={15} />}
          </Link>
        </div>
      </div>
    </div>
  , document.body);
}
