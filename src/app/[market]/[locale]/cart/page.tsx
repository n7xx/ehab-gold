"use client";

import React, { useEffect, useState } from "react";
import { ProductImage as Image } from "@/components/ProductImage";
import Link from "next/link";
import { Trash2, ShoppingBag, Calendar, ArrowLeft, ArrowRight, AlertTriangle } from "lucide-react";
import { formatGrams, formatMoney, type Locale, type MarketCode } from "@/lib/format";
import { useStore } from "@/components/StoreProvider";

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
  maxQty: number;
  billableMicroGrams: number;
  priceMinor: number;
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
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const isAr = locale === "ar";
  const base = `/${mCode}/${locale}`;
  const Arrow = isAr ? ArrowLeft : ArrowRight;

  const reloadCart = async () => {
    const res = await fetch("/api/v1/cart", { cache: "no-store" });
    if (res.ok) setCart(await res.json());
  };

  const updateQty = async (lineId: string, quantity: number) => {
    setBusy(true);
    try {
      const res = await fetch("/api/v1/cart", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lineId, quantity }),
      });
      if (res.ok) {
        setCart(await res.json());
        await refreshCart();
      }
    } finally {
      setBusy(false);
    }
  };

  const removeLine = async (lineId: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/cart?lineId=${encodeURIComponent(lineId)}`, { method: "DELETE" });
      if (res.ok) {
        setCart(await res.json());
        await refreshCart();
        toast(isAr ? "تمت إزالة القطعة من السلة" : "Item removed from bag", "warning");
      }
    } finally {
      setBusy(false);
    }
  };

  const applyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/v1/cart", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ couponCode: couponInput.trim() || null }),
      });
      if (res.ok) {
        const data = await res.json();
        setCart(data);
        toast(
          data.quotePreview?.appliedCouponCode
            ? isAr ? `تم تطبيق كوبون ${data.quotePreview.appliedCouponCode} على المصنعية فقط` : `Coupon ${data.quotePreview.appliedCouponCode} applied to workmanship`
            : isAr ? "تم تحديث السلة" : "Cart updated",
          data.quotePreview?.appliedCouponCode ? "success" : "warning"
        );
      }
    } finally {
      setBusy(false);
    }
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
                  <Image src={line.imageUrl} alt="" style={{ width: 84, height: 100, objectFit: "cover", borderRadius: 2 }}  width={84} height={100} />
                  <div>
                    <span className="badge badge-neutral mb-1">{isAr ? "في السلة (غير محجوزة)" : "In bag"}</span>
                    <div className="font-bold">
                      <Link href={`${base}/products/${line.slug}`}>{isAr ? line.nameAr : line.nameEn}</Link>
                    </div>
                    <div className="text-xs text-muted">
                      {isAr ? line.variantLabelAr : line.variantLabelEn} • {line.karat}K • <bdi className="tabular">{formatGrams(line.billableMicroGrams, locale)}</bdi>
                    </div>
                    <div className="text-xs text-emerald mt-1">{isAr ? line.branchNameAr : line.branchNameEn}</div>
                    {cart.quoteError ? (
                      <div className="text-sm mt-1">{isAr ? "آخر سعر معروف — غير قابل للتثبيت الآن" : "Last known price — not lockable now"}</div>
                    ) : (
                      <div className="tabular font-bold text-gold mt-1">{formatMoney(line.priceMinor, locale)}</div>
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
                  <button type="button" className="btn btn-outline btn-sm" aria-label={isAr ? "حذف" : "Remove"} onClick={() => removeLine(line.lineId)}>
                    <Trash2 size={15} color="#982F37" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <aside className="sticky-summary panel">
            <h2 style={{ fontSize: "1.2rem", marginBottom: 14 }}>{isAr ? "ملخص السلة" : "Order Summary"}</h2>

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
              ) : (
                <Link href={`${base}/checkout`} className="btn btn-primary btn-lg w-full">
                  {isAr ? "كمّل الشراء وتثبيت السعر" : "Proceed to Checkout"}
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
