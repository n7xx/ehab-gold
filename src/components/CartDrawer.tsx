"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ProductImage as Image } from "./ProductImage";
import Link from "next/link";
import { X, Trash2, Undo2, ShoppingBag } from "lucide-react";
import { formatMoney } from "@/lib/format";

interface DrawerLine {
  lineId: string;
  productId: string;
  variantId: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  imageUrl: string;
  karat: number;
  quantity: number;
  priceMinor: number;
}

export function CartDrawer({
  open,
  onClose,
  locale,
  onChanged,
}: {
  open: boolean;
  onClose: () => void;
  locale: "ar" | "en";
  onChanged: () => Promise<void>;
}) {
  const isAr = locale === "ar";
  const [lines, setLines] = useState<DrawerLine[]>([]);
  const [quoteError, setQuoteError] = useState<{ code: string; messageAr: string; messageEn: string } | null>(null);
  const [removed, setRemoved] = useState<DrawerLine | null>(null);
  const [loading, setLoading] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const market = "eg"; // Egypt only
  const base = `/${market}/${locale}`;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/cart", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setLines(data.lines ?? []);
        setQuoteError(data.quoteError ?? null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) load();
    });
    closeRef.current?.focus();
    return () => {
      cancelled = true;
    };
  }, [open, load]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const total = lines.reduce((sum, l) => sum + l.priceMinor, 0);

  const removeLine = async (line: DrawerLine) => {
    // DELETE is the removal contract; PATCH quantity is clamped to >= 1
    // server-side, so PATCH quantity 0 silently kept the line.
    const res = await fetch(`/api/v1/cart?lineId=${encodeURIComponent(line.lineId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      const data = await res.json();
      setLines(data.lines ?? []);
      setQuoteError(data.quoteError ?? null);
      setRemoved(line);
      await onChanged();
    }
  };

  const undoRemove = async () => {
    if (!removed) return;
    const res = await fetch("/api/v1/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productId: removed.productId,
        variantId: removed.variantId,
        quantity: removed.quantity,
        options: {},
      }),
    });
    if (res.ok) {
      setRemoved(null);
      await load();
      await onChanged();
    }
  };

  return (
    <div className="cart-drawer-backdrop" onClick={onClose}>
      <aside
        className="cart-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={isAr ? "سلة التسوق" : "Shopping bag"}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cart-drawer-head">
          <h2>
            <ShoppingBag size={20} aria-hidden="true" /> {isAr ? "سلتك" : "Your bag"}
          </h2>
          <button
            ref={closeRef}
            type="button"
            className="float-icon-btn"
            aria-label={isAr ? "إغلاق السلة" : "Close bag"}
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        {removed && (
          <div className="callout mb-4" role="status">
            <span>{isAr ? "اتشالت القطعة من السلة." : "Item removed."}</span>
            <button type="button" className="btn-link" onClick={undoRemove}>
              <Undo2 size={14} /> {isAr ? "تراجع" : "Undo"}
            </button>
          </div>
        )}

        {loading ? (
          <p className="text-secondary">{isAr ? "جار تحميل السلة..." : "Loading bag..."}</p>
        ) : lines.length === 0 ? (
          <div className="empty-state">
            <h3>{isAr ? "السلة فاضية" : "Your bag is empty"}</h3>
            <p>{isAr ? "اختاري قطعة وهتظهر هنا من غير ما تسيبي الصفحة." : "Add a piece and it will appear here."}</p>
            <Link href={`${base}/shop`} className="btn btn-dark" onClick={onClose}>
              {isAr ? "تصفحي المتجر" : "Browse shop"}
            </Link>
          </div>
        ) : (
          <>
            <ul className="cart-drawer-lines">
              {lines.map((l) => (
                <li key={l.lineId} className="cart-drawer-line">
                  <Image src={l.imageUrl} alt="" width={72} height={90} sizes="72px" />
                  <div>
                    <Link href={`${base}/products/${l.slug}`} onClick={onClose}>
                      {isAr ? l.nameAr : l.nameEn}
                    </Link>
                    <span className="text-sm text-secondary">
                      {isAr ? `عيار ${l.karat}` : `${l.karat}K`} × {l.quantity}
                    </span>
                    {quoteError ? (
                      <span className="text-sm">{isAr ? "آخر سعر غير قابل للتثبيت الآن" : "Last price not lockable now"}</span>
                    ) : (
                      <strong className="tabular">{formatMoney(l.priceMinor, locale, "EGP")}</strong>
                    )}
                  </div>
                  <button
                    type="button"
                    className="float-icon-btn"
                    aria-label={isAr ? "حذف من السلة" : "Remove from bag"}
                    onClick={() => removeLine(l)}
                  >
                    <Trash2 size={16} />
                  </button>
                </li>
              ))}
            </ul>
            <p className="text-sm text-secondary">
              {isAr
                ? "السلة لا تحجز القطعة ولا تثبت السعر. التثبيت بيحصل في خطوة المراجعة لمدة 5 دقائق."
                : "The bag does not reserve stock or lock price. Locking happens at review for 5 minutes."}
            </p>
            {quoteError ? (
              <>
                <div className="callout callout-error" role="alert">
                  <span>{isAr ? quoteError.messageAr : quoteError.messageEn}</span>
                </div>
                <div className="cart-drawer-total">
                  <span>{isAr ? "الإجمالي" : "Total"}</span>
                  <strong>{isAr ? "عند تحديث سعر السوق" : "When the market rate updates"}</strong>
                </div>
                <button type="button" className="btn btn-primary btn-lg cart-drawer-cta" onClick={load}>
                  {isAr ? "إعادة المحاولة" : "Retry"}
                </button>
                <Link href={`${base}/book?service=general_visit`} className="btn btn-outline btn-lg cart-drawer-cta" onClick={onClose}>
                  {isAr ? "حجز زيارة للفرع" : "Book a showroom visit"}
                </Link>
              </>
            ) : (
              <>
                <div className="cart-drawer-total">
                  <span>{isAr ? "الإجمالي التقريبي الآن" : "Current estimate"}</span>
                  <strong className="tabular">{formatMoney(total, locale, "EGP")}</strong>
                </div>
                <Link href={`${base}/checkout`} className="btn btn-primary btn-lg cart-drawer-cta" onClick={onClose}>
                  {isAr ? "إتمام الشراء" : "Checkout"}
                </Link>
              </>
            )}
            <Link href={`${base}/cart`} className="btn-link cart-drawer-cta" onClick={onClose}>
              {isAr ? "عرض السلة كاملة" : "View full bag"}
            </Link>
            <button type="button" className="btn btn-outline btn-lg cart-drawer-cta" onClick={onClose}>
              {isAr ? "كملي التسوق" : "Continue shopping"}
            </button>
          </>
        )}
      </aside>
    </div>
  );
}
