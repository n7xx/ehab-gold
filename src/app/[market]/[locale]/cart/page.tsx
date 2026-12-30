"use client";

import React, { useEffect, useState } from "react";
import { ProductImage as Image } from "@/components/ProductImage";
import Link from "next/link";
import { Trash2, ShoppingBag, Calendar, ArrowLeft, ArrowRight, AlertTriangle } from "lucide-react";
import { formatGrams, formatMoney, type Locale, type MarketCode } from "@/lib/format";
import { useStore } from "@/components/StoreProvider";
import { couponStatusMessage, pairCustomizationLines, validatePairCustomization, type CouponStatus } from "@/lib/ux-integrity";
import { isIllustrativeImage } from "@/components/ProductCard";

interface CartLine {
  lineId: string;
  productId: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  imageUrl: string;
  karat: number;
  variantId: string;
  variantLabelAr: string;
  variantLabelEn: string;
  quantity: number;
  isStandardQty: boolean;
  isPairBands: boolean;
  pieceCount: number;
  totalPieces: number;
  maxQty: number;
  unitBillableMicroGrams: number;
  billableMicroGrams: number;
  unitPriceMinor: number;
  priceMinor: number;
  unitId: string | null;
  options: Record<string, unknown>;
  customizationValid: boolean;
  purchasable: boolean;
  metalMinor: number;
  workmanshipMinor: number;
  stonesMinor: number;
  availabilityState: string;
  branchNameAr: string;
  branchNameEn: string;
}

interface CartPayload {
  lines: CartLine[];
  couponCode: string | null;
  couponStatus: CouponStatus;
  quotePreview: {
    metalTotalMinor: number;
    workmanshipTotalMinor: number;
    stonesTotalMinor: number;
    discountTotalMinor: number;
    payableMinor: number;
    appliedCouponCode: string | null;
  } | null;
  quoteError: { code: string; messageAr: string; messageEn: string } | null;
}

export default function CartPage({ params }: { params: Promise<{ market: string; locale: string }> }) {
  const [mCode, setMCode] = useState<MarketCode>("eg");
  const [locale, setLocale] = useState<Locale>("ar");
  const [cart, setCart] = useState<CartPayload | null>(null);
  const [couponInput, setCouponInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [couponStatus, setCouponStatus] = useState<CouponStatus>("none");
  const [removedLine, setRemovedLine] = useState<CartLine | null>(null);
  const [editingLineId, setEditingLineId] = useState<string | null>(null);
  const [editSizes, setEditSizes] = useState({ sizeHis: "", sizeHer: "", engraveHis: "", engraveHer: "" });
  const [editError, setEditError] = useState<string | null>(null);
  const { refreshCart, toast } = useStore();

  useEffect(() => {
    params.then((p) => {
      setMCode("eg"); // Egypt only
      setLocale(p.locale === "en" ? "en" : "ar");
    });
  }, [params]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/v1/cart", { cache: "no-store" })
      .then(async (res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setCart(data);
        setCouponInput(data.couponCode ?? "");
        setCouponStatus(data.couponStatus ?? "none");
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const isAr = locale === "ar";
  const base = `/${mCode}/${locale}`;
  const Arrow = isAr ? ArrowLeft : ArrowRight;

  const reloadCart = async () => {
    const res = await fetch("/api/v1/cart", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setCart(data);
      setCouponStatus(data.couponStatus ?? "none");
    }
  };

  const updateQty = async (lineId: string, quantity: number) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/v1/cart", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lineId, quantity }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setCart(data);
        setCouponStatus(data.couponStatus ?? "none");
        await refreshCart();
      } else {
        toast(isAr ? data.messageAr || "تعذر تحديث الكمية، والسلة لم تتغير." : data.messageEn || "Could not update quantity; your bag is unchanged.", "warning");
      }
    } finally { setBusy(false); }
  };

  const removeLine = async (line: CartLine) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/cart?lineId=${encodeURIComponent(line.lineId)}`, { method: "DELETE" });
      if (res.ok) {
        const data = await res.json();
        setCart(data);
        setCouponStatus(data.couponStatus ?? "none");
        setRemovedLine(line);
        await refreshCart();
      } else {
        toast(isAr ? "تعذر حذف القطعة، والسلة لم تتغير." : "Could not remove the item; your bag is unchanged.", "warning");
      }
    } finally { setBusy(false); }
  };

  const undoRemove = async () => {
    if (!removedLine || busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/v1/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: removedLine.productId,
          variantId: removedLine.variantId,
          unitId: removedLine.unitId,
          quantity: removedLine.quantity,
          options: removedLine.options,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setCart(data);
        setCouponStatus(data.couponStatus ?? "none");
        setRemovedLine(null);
        await refreshCart();
      } else {
        toast(isAr ? data.messageAr || "تعذرت استعادة القطعة." : data.messageEn || "Could not restore the item.", "warning");
      }
    } finally { setBusy(false); }
  };

  const startEdit = (line: CartLine) => {
    setEditingLineId(line.lineId);
    setEditError(null);
    setEditSizes({
      sizeHis: String(line.options.sizeHis ?? ""),
      sizeHer: String(line.options.sizeHer ?? ""),
      engraveHis: String(line.options.engraveHis ?? ""),
      engraveHer: String(line.options.engraveHer ?? ""),
    });
  };

  const saveEdit = async (line: CartLine) => {
    const pair = validatePairCustomization(editSizes);
    if (!pair.ok) { setEditError(isAr ? pair.messageAr : pair.messageEn); return; }
    setBusy(true);
    try {
      const res = await fetch("/api/v1/cart", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lineId: line.lineId, options: pair.value }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setCart(data);
        setCouponStatus(data.couponStatus ?? "none");
        setEditingLineId(null);
        toast(isAr ? "اتحدثت المقاسات والنقوش، واتعاد التحقق من السعر والتوفر." : "Sizes and engraving updated; price and availability rechecked.", "success");
      } else {
        setEditError(isAr ? data.messageAr || "تعذر حفظ التعديل." : data.messageEn || "Could not save the edit.");
      }
    } finally { setBusy(false); }
  };

  const applyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setCouponStatus("checking");
    try {
      const res = await fetch("/api/v1/cart", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ couponCode: couponInput.trim() || null }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setCart(data);
        const status = (data.couponStatus ?? "none") as CouponStatus;
        setCouponStatus(status);
        if (status !== "none") toast(couponStatusMessage(status, locale, data.couponCode), status === "applied" ? "success" : "warning");
      } else {
        setCouponStatus("rejected");
        toast(isAr ? "تعذر التحقق من الكوبون، وإجمالي الطلب لم يتغير." : "Coupon could not be checked; your total is unchanged.", "warning");
      }
    } finally { setBusy(false); }
  };

  const removeCoupon = async () => {
    setCouponInput("");
    setBusy(true);
    try {
      const res = await fetch("/api/v1/cart", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ couponCode: null }),
      });
      if (res.ok) {
        const data = await res.json();
        setCart(data);
        setCouponStatus("none");
      }
    } finally { setBusy(false); }
  };

  if (!cart) {
    return <div className="container section"><p className="text-muted">{isAr ? "جاري تحميل السلة..." : "Loading bag..."}</p></div>;
  }

  return (
    <div className="container section-tight">
      <div className="section-header">
        <div>
          <span className="eyebrow">{isAr ? "سلة المشتريات" : "Shopping Bag"}</span>
          <h1 className="section-title">{isAr ? "في السلة (ليست محجوزة بعد)" : "In Your Bag (Not Yet Reserved)"}</h1>
          <p className="text-sm text-secondary mt-1">
            {isAr
              ? "السلة وحدها لا تضمن التوفر أو تثبّت السعر. تثبيت السعر والحجز المؤقت يتمان عند مراجعة الطلب."
              : "Items in your bag are not reserved or price-locked until checkout review."}
          </p>
        </div>
      </div>

      {cart.quoteError && (
        <div className="callout callout-error mb-6">
          <AlertTriangle size={18} />
          <span>{isAr ? cart.quoteError.messageAr : cart.quoteError.messageEn}</span>
        </div>
      )}

      {removedLine && (
        <div className="callout mb-4" role="status">
          <span>{isAr ? "اتشالت القطعة من السلة." : "Item removed from your bag."}</span>
          <button type="button" className="btn-link" disabled={busy} onClick={undoRemove}>{isAr ? "تراجع" : "Undo"}</button>
        </div>
      )}

      {cart.lines.length === 0 ? (
        <div className="panel" style={{ textAlign: "center", padding: "56px 24px" }}>
          <ShoppingBag size={40} color="#79531D" style={{ margin: "0 auto 14px" }} />
          <h2>{isAr ? "سلتك فارغة حاليًا" : "Your bag is currently empty"}</h2>
          <p className="text-secondary text-sm mb-4">
            {isAr ? "تصفّحي المشغولات أو كوّني شبكتك حسب ميزانيتك." : "Explore our catalog or compose your bridal suite."}
          </p>
          <div className="flex gap-3 justify-center flex-wrap" style={{ justifyContent: "center" }}>
            <Link href={`${base}/shop`} className="btn btn-dark">{isAr ? "تصفح كل الذهب" : "Explore Gold"}</Link>
            <Link href={`${base}/bridal/builder`} className="btn btn-primary">{isAr ? "كوّني شبكتك" : "Bridal Builder"}</Link>
          </div>
        </div>
      ) : (
        <div className="split-layout">
          <div className="flex-col gap-3">
            {cart.lines.map((line) => (
              <div key={line.lineId} className="panel flex items-center justify-between gap-4 flex-wrap" style={{ padding: 16 }}>
                <div className="flex items-center gap-4" style={{ flex: 1, minWidth: 240 }}>
                  <span style={{ position: "relative", display: "inline-block", flexShrink: 0 }}>
                    <Image src={line.imageUrl}
                      alt={isIllustrativeImage(line.imageUrl)
                        ? isAr ? `صورة توضيحية: ${line.nameAr}` : `Illustrative photo: ${line.nameEn}`
                        : isAr ? line.nameAr : line.nameEn}
                      style={{ width: 84, height: 100, objectFit: "cover", borderRadius: 2 }} width={84} height={100} />
                    {isIllustrativeImage(line.imageUrl) && (
                      <span className="badge badge-illustrative product-illustrative" style={{ fontSize: 10 }}>
                        {isAr ? "توضيحية" : "Illustrative"}
                      </span>
                    )}
                  </span>
                  <div>
                    <span className="badge badge-neutral mb-1">{isAr ? "في السلة (غير محجوزة)" : "In bag"}</span>
                    <div className="font-bold">
                      <Link href={`${base}/products/${line.slug}?variantId=${encodeURIComponent(line.variantId)}`}>{isAr ? line.nameAr : line.nameEn}</Link>
                    </div>
                    <div className="text-xs text-muted">
                      {isAr ? line.variantLabelAr : line.variantLabelEn} • {line.karat}K • <bdi className="tabular">{formatGrams(line.billableMicroGrams, locale)}</bdi>
                      {line.quantity > 1
                        ? (isAr ? ` • ${line.quantity} وحدات بيع (${line.totalPieces} قطعة) • وزن الوحدة ${formatGrams(line.unitBillableMicroGrams, locale)}` : ` • ${line.quantity} sale units (${line.totalPieces} pieces) • unit weight ${formatGrams(line.unitBillableMicroGrams, locale)}`)
                        : line.pieceCount > 1
                          ? (isAr ? ` • وحدة بيع واحدة (${line.pieceCount} قطع)` : ` • 1 sale unit (${line.pieceCount} pieces)`)
                          : ""}
                    </div>
                    {line.isPairBands && editingLineId !== line.lineId && (
                      <div className="text-sm mt-1">
                        {pairCustomizationLines(line.options, locale).map((text) => <div key={text}>{text}</div>)}
                        <button type="button" className="btn-link" disabled={busy} onClick={() => startEdit(line)}>
                          {isAr ? "تعديل المقاسات والنقوش" : "Edit sizes & engraving"}
                        </button>
                      </div>
                    )}
                    {line.isPairBands && editingLineId === line.lineId && (
                      <div className="panel-ivory mt-2" style={{ padding: 12 }}>
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                          <div className="field">
                            <label className="field-label text-xs" htmlFor={`cart-size-his-${line.lineId}`}>{isAr ? "مقاس الدبلة الأولى" : "Band 1 size"}</label>
                            <input id={`cart-size-his-${line.lineId}`} className="input tabular" inputMode="decimal" value={editSizes.sizeHis} onChange={(e) => setEditSizes((v) => ({ ...v, sizeHis: e.target.value }))} />
                          </div>
                          <div className="field">
                            <label className="field-label text-xs" htmlFor={`cart-size-her-${line.lineId}`}>{isAr ? "مقاس الدبلة الثانية" : "Band 2 size"}</label>
                            <input id={`cart-size-her-${line.lineId}`} className="input tabular" inputMode="decimal" value={editSizes.sizeHer} onChange={(e) => setEditSizes((v) => ({ ...v, sizeHer: e.target.value }))} />
                          </div>
                          <div className="field">
                            <label className="field-label text-xs" htmlFor={`cart-engrave-his-${line.lineId}`}>{isAr ? "نقش الأولى" : "Engraving 1"}</label>
                            <input id={`cart-engrave-his-${line.lineId}`} className="input" maxLength={64} value={editSizes.engraveHis} onChange={(e) => setEditSizes((v) => ({ ...v, engraveHis: e.target.value }))} />
                          </div>
                          <div className="field">
                            <label className="field-label text-xs" htmlFor={`cart-engrave-her-${line.lineId}`}>{isAr ? "نقش الثانية" : "Engraving 2"}</label>
                            <input id={`cart-engrave-her-${line.lineId}`} className="input" maxLength={64} value={editSizes.engraveHer} onChange={(e) => setEditSizes((v) => ({ ...v, engraveHer: e.target.value }))} />
                          </div>
                        </div>
                        {editError && <p className="field-error" role="alert">{editError}</p>}
                        <div className="flex gap-2 mt-2">
                          <button type="button" className="btn btn-dark btn-sm" disabled={busy} onClick={() => saveEdit(line)}>{isAr ? "حفظ وإعادة التحقق" : "Save & recheck"}</button>
                          <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => setEditingLineId(null)}>{isAr ? "إلغاء" : "Cancel"}</button>
                        </div>
                      </div>
                    )}
                    {!line.purchasable && (
                      <div className="text-sm mt-1" role="alert">{isAr ? "القطعة دي غير قابلة للشراء حاليًا (نقل أو نفاد)، فمش هتكمل لمراجعة الطلب." : "This item is not purchasable right now (transfer or sold out), so it cannot continue to review."}</div>
                    )}
                    <div className="text-xs text-emerald mt-1">{isAr ? line.branchNameAr : line.branchNameEn}</div>
                    {cart.quoteError ? (
                      <div className="text-sm mt-1">{isAr ? "آخر سعر معروف — غير قابل للتثبيت الآن" : "Last known price — not lockable now"}</div>
                    ) : (
                      <div className="tabular font-bold text-gold mt-1">
                        {line.quantity > 1
                          ? (isAr ? `سعر الوحدة ${formatMoney(line.unitPriceMinor, locale)} × ${line.quantity} = ${formatMoney(line.priceMinor, locale)}` : `Unit ${formatMoney(line.unitPriceMinor, locale)} × ${line.quantity} = ${formatMoney(line.priceMinor, locale)}`)
                          : formatMoney(line.priceMinor, locale)}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {line.isStandardQty && (
                    <div className="flex items-center gap-2">
                      <button type="button" className="btn btn-outline btn-sm" disabled={busy || line.quantity <= 1} onClick={() => updateQty(line.lineId, line.quantity - 1)}>−</button>
                      <span className="tabular font-bold">{line.quantity}</span>
                      <button type="button" className="btn btn-outline btn-sm" disabled={busy || line.quantity >= line.maxQty} aria-label={isAr ? "زيادة الكمية" : "Increase quantity"} onClick={() => updateQty(line.lineId, line.quantity + 1)}>+</button>
                    </div>
                  )}
                  <button type="button" className="btn btn-outline btn-sm" disabled={busy} aria-busy={busy} aria-label={isAr ? `حذف ${line.nameAr}` : `Remove ${line.nameEn}`} onClick={() => removeLine(line)}>
                    <Trash2 size={15} color="#982F37" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <aside className="sticky-summary panel">
            <h2 style={{ fontSize: "1.2rem", marginBottom: 14 }}>{isAr ? "ملخص السلة" : "Order Summary"}</h2>
            <p className="text-sm text-secondary mb-4">
              {isAr
                ? `${cart.lines.reduce((a, l) => a + l.quantity, 0)} وحدة بيع • ${cart.lines.reduce((a, l) => a + l.totalPieces, 0)} قطعة فعلية`
                : `${cart.lines.reduce((a, l) => a + l.quantity, 0)} sale units • ${cart.lines.reduce((a, l) => a + l.totalPieces, 0)} physical pieces`}
            </p>

            <form onSubmit={applyCoupon} className="flex gap-2 mb-4">
              <input
                id="cart-coupon"
                aria-label={isAr ? "كوبون المصنعية" : "Workmanship coupon"}
                className="input"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                placeholder={isAr ? "كوبون المصنعية إن وجد" : "Workmanship coupon, if available"}
              />
              <button type="submit" className="btn btn-outline btn-sm" disabled={busy}>
                {isAr ? "تطبيق" : "Apply"}
              </button>
            </form>
            {couponStatus !== "none" && (
              <div className={`callout ${couponStatus === "applied" ? "callout-success" : couponStatus === "checking" ? "" : "callout-warning"} mb-4`} role="status">
                <span>{couponStatusMessage(couponStatus, locale, cart.couponCode)}</span>
                {cart.couponCode && couponStatus !== "checking" && (
                  <button type="button" className="btn-link" disabled={busy} onClick={removeCoupon}>{isAr ? "إزالة الكوبون" : "Remove coupon"}</button>
                )}
              </div>
            )}

            {cart.quotePreview && (
              <div className="flex-col gap-2 text-sm mb-4">
                <div className="flex justify-between"><span>{isAr ? "قيمة المعدن" : "Metal"}</span><bdi className="tabular">{formatMoney(cart.quotePreview.metalTotalMinor, locale)}</bdi></div>
                <div className="flex justify-between"><span>{isAr ? "المصنعية" : "Workmanship"}</span><bdi className="tabular">{formatMoney(cart.quotePreview.workmanshipTotalMinor, locale)}</bdi></div>
                <div className="flex justify-between"><span>{isAr ? "الفصوص" : "Stones"}</span><bdi className="tabular">{formatMoney(cart.quotePreview.stonesTotalMinor, locale)}</bdi></div>
                {cart.quotePreview.discountTotalMinor > 0 && (
                  <div className="flex justify-between text-emerald">
                    <span>{isAr ? `خصم (${cart.quotePreview.appliedCouponCode})` : `Discount (${cart.quotePreview.appliedCouponCode})`}</span>
                    <bdi className="tabular">−{formatMoney(cart.quotePreview.discountTotalMinor, locale)}</bdi>
                  </div>
                )}
                <div className="flex justify-between text-xs text-muted">
                  <span>{isAr ? "التوصيل" : "Delivery"}</span>
                  <span>{isAr ? "يُحسب في الدفع (مجاني للاستلام)" : "Calculated at checkout"}</span>
                </div>
                <hr className="divider" />
                <div className="flex justify-between font-bold text-lg">
                  <span>{isAr ? "الإجمالي التقديري" : "Estimated Total"}</span>
                  <bdi className="tabular text-gold">{formatMoney(cart.quotePreview.payableMinor, locale)}</bdi>
                </div>
              </div>
            )}

            <div className="flex-col gap-2">
              {cart.quoteError ? (
                <>
                  {/* EG-002: stale/unavailable pricing must not lead into a
                      checkout that can issue a quote. Retry or visit. */}
                  <button type="button" className="btn btn-primary btn-lg w-full" disabled={busy} onClick={reloadCart}>
                    {isAr ? "إعادة محاولة تحديث السعر" : "Retry price update"}
                  </button>
                  <p className="text-xs text-muted">
                    {isAr
                      ? "إتمام الشراء متوقف حتى يصل سعر سوق حديث قابل للتثبيت. سلتك محفوظة."
                      : "Checkout is paused until a fresh lockable market rate arrives. Your bag is preserved."}
                  </p>
                </>
              ) : cart.lines.some((l) => !l.purchasable || !l.customizationValid) ? (
                <>
                  <button type="button" className="btn btn-primary btn-lg w-full" disabled>
                    {isAr ? "كمّل الشراء وتثبيت السعر" : "Proceed to Checkout"}
                  </button>
                  <p className="text-xs text-muted" role="alert">
                    {isAr ? "إتمام الشراء متوقف لحد ما تعدّل المقاسات الناقصة أو تشيل القطعة غير القابلة للشراء." : "Checkout is paused until incomplete sizes are fixed or the unavailable item is removed."}
                  </p>
                </>
              ) : (
                <Link href={`${base}/checkout`} className="btn btn-primary btn-lg w-full" aria-disabled={busy} onClick={(e) => { if (busy) e.preventDefault(); }}>
                  {busy ? (isAr ? "جار تحديث السلة..." : "Updating bag...") : (isAr ? "كمّل الشراء وتثبيت السعر" : "Proceed to Checkout")}
                  <Arrow size={17} />
                </Link>
              )}
              <Link href={`${base}/book?service=general_visit`} className="btn btn-outline w-full">
                <Calendar size={16} />
                {isAr ? "احجز زيارة في فرع السيوف" : "Book a Showroom Visit"}
              </Link>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
