"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { trackEvent } from "@/lib/analytics";
import { multiTabConflict, parseCompareEntries, type CompareEntry } from "@/lib/ux-integrity";
const CartDrawer = dynamic(() => import("./CartDrawer").then((m) => m.CartDrawer), { ssr: false });

export interface WishlistItemLocal {
  productId: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  imageUrl: string;
  karat: number;
  priceMinor: number;
  /** UX-006: exact saved variant when saved from PDP/QuickView. */
  variantId?: string;
  variantLabelAr?: string;
  variantLabelEn?: string;
  availabilityState?: string;
  listName: string;
  /** When the displayed price was captured (EG-018). */
  savedAt?: string;
}

export interface ToastMsg {
  id: string;
  text: string;
  tone: "success" | "error" | "warning";
}

interface StoreContextValue {
  cartCount: number;
  refreshCart: () => Promise<void>;
  wishlist: WishlistItemLocal[];
  toggleWishlist: (item: Omit<WishlistItemLocal, "listName">, listName?: string) => void;
  /** UX-085: undo restores the exact record, original savedAt and position. */
  restoreWishlist: (item: WishlistItemLocal, index: number) => void;
  isInWishlist: (productId: string, variantId?: string) => boolean;
  compareIds: string[];
  /** UX-016: exact variant captured when each piece was added. */
  compareEntries: CompareEntry[];
  isCompared: (productId: string, variantId?: string) => boolean;
  restoreCompare: (entry: CompareEntry, index: number) => void;
  /** False until localStorage compare/wishlist have been read (EG-004). */
  storeHydrated: boolean;
  toggleCompare: (
    productId: string,
    label?: string,
    variant?: { variantId?: string; variantLabelAr?: string; variantLabelEn?: string }
  ) => void;
  clearCompare: () => void;
  toast: (text: string, tone?: ToastMsg["tone"]) => void;
  openCart: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const WL_KEY = "eg_wishlist_v1";
const CMP_KEY = "eg_compare_v1";
const CART_PING_KEY = "eg_cart_changed_v1";

export function StoreProvider({ children, locale }: { children: React.ReactNode; locale: "ar" | "en" }) {
  const [cartCount, setCartCount] = useState(0);
  const [wishlist, setWishlist] = useState<WishlistItemLocal[]>([]);
  const [compareEntries, setCompareEntries] = useState<CompareEntry[]>([]);
  const compareIds = React.useMemo(() => compareEntries.map((e) => e.productId), [compareEntries]);
  const [multiTabMsg, setMultiTabMsg] = useState<string | null>(null);
  const [storeHydrated, setStoreHydrated] = useState(false);
  const [toasts, setToasts] = useState<ToastMsg[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => {
    if (!pathname) return;
    const locale = pathname.includes("/en") ? "en" : "ar";
    if (pathname.includes("/products/")) trackEvent("view_item", { locale, item_id: pathname.split("/products/")[1] });
    else if (pathname.endsWith("/prices")) trackEvent("price_view", { locale });
    else if (pathname.endsWith("/checkout")) trackEvent("begin_checkout", { locale });
    else if (pathname.endsWith("/shop") || pathname.includes("/jewelry/") || pathname.includes("/bullion/")) trackEvent("view_item_list", { locale, list_id: pathname.split("/").pop() });
  }, [pathname]);
  const firstPathRef = React.useRef(true);

  // EG-012: entering a product page starts at the top with focus on its
  // H1. List pages are untouched so Back restores filters/scroll there.
  useEffect(() => {
    if (firstPathRef.current) { firstPathRef.current = false; return; }
    if (!pathname || !pathname.includes("/products/")) return;
    window.scrollTo(0, 0);
    const h1 = document.querySelector<HTMLElement>("h1");
    if (h1) {
      if (!h1.hasAttribute("tabindex")) h1.setAttribute("tabindex", "-1");
      h1.focus({ preventScroll: true });
    }
  }, [pathname]);

  const toast = useCallback((text: string, tone: ToastMsg["tone"] = "success") => {
    const id = `${Date.now()}_${Math.random()}`;
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const refreshCartCount = useCallback(async (broadcast: boolean) => {
    try {
      const res = await fetch("/api/v1/cart", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setCartCount(data.count ?? 0);
        if (broadcast) {
          // UX-076: tell other tabs the shared bag changed; they refresh
          // and say so instead of showing a stale count/selection.
          try { localStorage.setItem(CART_PING_KEY, JSON.stringify({ at: Date.now(), count: data.count ?? 0 })); } catch {}
        }
      }
    } catch {
      // ignore offline
    }
  }, []);
  const refreshCart = useCallback(async () => { await refreshCartCount(true); }, [refreshCartCount]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/v1/cart", { cache: "no-store" })
      .then(async (res) => (res.ok ? res.json() : null))
      .then((data) => { if (!cancelled && data) setCartCount(data.count ?? 0); })
      .catch(() => {});
    const readStored = () => {
      try {
        const savedWl = localStorage.getItem(WL_KEY);
        if (savedWl) {
          const parsed = JSON.parse(savedWl);
          if (Array.isArray(parsed)) {
            setWishlist(parsed.filter((x) => x && typeof x.productId === "string" && typeof x.slug === "string"));
          }
        }
        const savedCmp = localStorage.getItem(CMP_KEY);
        if (savedCmp) {
          // Legacy bare-id arrays and new variant entries both parse;
          // dedupe/cap so a corrupted value cannot fake an empty page.
          setCompareEntries(parseCompareEntries(JSON.parse(savedCmp)));
        }
      } catch {
        // ignore storage errors
      } finally {
        if (!cancelled) setStoreHydrated(true);
      }
    };
    Promise.resolve().then(() => { if (!cancelled) readStored(); });
    const onStorage = (e: StorageEvent) => {
      if (e.key === CMP_KEY || e.key === WL_KEY) {
        const conflict = multiTabConflict(e.key === WL_KEY ? "wishlist" : "compare", e.oldValue, e.newValue);
        readStored();
        if (conflict) setMultiTabMsg(locale === "ar" ? conflict.messageAr : conflict.messageEn);
      } else if (e.key === CART_PING_KEY && e.newValue && e.newValue !== e.oldValue) {
        const conflict = multiTabConflict("cart", e.oldValue, e.newValue);
        void refreshCartCount(false);
        if (conflict) setMultiTabMsg(locale === "ar" ? conflict.messageAr : conflict.messageEn);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => { cancelled = true; window.removeEventListener("storage", onStorage); };
  }, [locale, refreshCartCount]);

  const toggleWishlist = useCallback(
    (item: Omit<WishlistItemLocal, "listName">, listName = locale === "ar" ? "المفضلة" : "Wishlist") => {
      setWishlist((prev) => {
        const exact = prev.some((x) => x.productId === item.productId && (x.variantId ?? "") === (item.variantId ?? ""));
        const legacy = !exact && item.variantId
          ? prev.some((x) => x.productId === item.productId && !x.variantId)
          : false;
        const exists = exact;
        const next = exact
          ? prev.filter((x) => !(x.productId === item.productId && (x.variantId ?? "") === (item.variantId ?? "")))
          : legacy
            ? prev.map((x) => x.productId === item.productId && !x.variantId
                ? { ...item, listName, savedAt: x.savedAt ?? new Date().toISOString() }
                : x)
            : [{ ...item, listName, savedAt: item.savedAt ?? new Date().toISOString() }, ...prev];
        try {
          localStorage.setItem(WL_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        toast(
          exists
            ? locale === "ar" ? "تمت الإزالة من المفضلة" : "Removed from wishlist"
            : locale === "ar" ? `تم الحفظ في «${listName}»` : `Saved to "${listName}"`,
          "success"
        );
        return next;
      });
    },
    [locale, toast]
  );

  const restoreWishlist = useCallback((item: WishlistItemLocal, index: number) => {
    setWishlist((prev) => {
      if (prev.some((x) => x.productId === item.productId && (x.variantId ?? "") === (item.variantId ?? ""))) return prev;
      const next = [...prev];
      next.splice(Math.max(0, Math.min(index, next.length)), 0, item);
      try { localStorage.setItem(WL_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  }, []);

  const isInWishlist = useCallback(
    (productId: string, variantId?: string) => variantId
      ? wishlist.some((x) => x.productId === productId && x.variantId === variantId)
      : wishlist.some((x) => x.productId === productId),
    [wishlist]
  );

  const toggleCompare = useCallback(
    (
      productId: string,
      label?: string,
      variant?: { variantId?: string; variantLabelAr?: string; variantLabelEn?: string }
    ) => {
      setCompareEntries((prev) => {
        const existing = prev.find((e) => e.productId === productId);
        const sameVariant = existing && (existing.variantId ?? "") === (variant?.variantId ?? "");
        let next: CompareEntry[];
        if (existing && sameVariant) {
          next = prev.filter((e) => e.productId !== productId);
          toast(locale === "ar" ? "تمت الإزالة من المقارنة" : "Removed from compare", "warning");
        } else if (existing) {
          // Same design, different size/color: update the compared
          // variant explicitly instead of removing or silently keeping.
          next = prev.map((e) =>
            e.productId === productId
              ? { productId, variantId: variant?.variantId, variantLabelAr: variant?.variantLabelAr, variantLabelEn: variant?.variantLabelEn, addedAt: e.addedAt }
              : e
          );
          toast(
            locale === "ar"
              ? `اتحدّث متغير المقارنة${variant?.variantLabelAr ? ` إلى ${variant.variantLabelAr}` : ""}`
              : `Comparison variant updated${variant?.variantLabelEn ? ` to ${variant.variantLabelEn}` : ""}`,
            "success"
          );
        } else if (prev.length >= 4) {
          toast(
            locale === "ar" ? "يمكن مقارنة حتى 4 قطع كحد أقصى" : "You can compare up to 4 items",
            "warning"
          );
          return prev;
        } else {
          next = [
            ...prev,
            {
              productId,
              variantId: variant?.variantId,
              variantLabelAr: variant?.variantLabelAr,
              variantLabelEn: variant?.variantLabelEn,
              addedAt: new Date().toISOString(),
            },
          ];
          toast(
            locale === "ar"
              ? `أضيفت للمقارنة (${next.length}/4)${label ? ` — ${label}` : ""}${variant?.variantLabelAr ? ` • ${variant.variantLabelAr}` : ""}`
              : `Added to compare (${next.length}/4)${variant?.variantLabelEn ? ` • ${variant.variantLabelEn}` : ""}`,
            "success"
          );
        }
        try { localStorage.setItem(CMP_KEY, JSON.stringify(next)); } catch {}
        return next;
      });
    },
    [locale, toast]
  );

  const isCompared = useCallback(
    (productId: string, variantId?: string) =>
      compareEntries.some(
        (e) => e.productId === productId && (variantId === undefined || (e.variantId ?? "") === variantId)
      ),
    [compareEntries]
  );

  const restoreCompare = useCallback((entry: CompareEntry, index: number) => {
    setCompareEntries((prev) => {
      if (prev.some((e) => e.productId === entry.productId) || prev.length >= 4) return prev;
      const next = [...prev];
      next.splice(Math.max(0, Math.min(index, next.length)), 0, entry);
      try { localStorage.setItem(CMP_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  }, []);

  const clearCompare = useCallback(() => {
    setCompareEntries([]);
    try { localStorage.setItem(CMP_KEY, "[]"); } catch {}
  }, []);

  return (
    <StoreContext.Provider
      value={{ cartCount, refreshCart, wishlist, toggleWishlist, restoreWishlist, isInWishlist, compareIds, compareEntries, isCompared, restoreCompare, storeHydrated, toggleCompare, clearCompare, toast, openCart: () => setCartOpen(true) }}
    >
      {multiTabMsg && (
        <div className="multi-tab-banner" role="status">
          <span>{multiTabMsg}</span>
          <button type="button" className="btn btn-outline btn-sm" style={{ minHeight: 44 }}
            onClick={() => setMultiTabMsg(null)}>
            {locale === "ar" ? "فهمت" : "Got it"}
          </button>
        </div>
      )}
      {children}
      {cartOpen && <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} locale={locale} onChanged={refreshCart} />}
      <div className="toast-container" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.tone}`}>
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    return {
      cartCount: 0,
      refreshCart: async () => {},
      wishlist: [],
      toggleWishlist: () => {},
      restoreWishlist: () => {},
      isInWishlist: () => false,
      compareIds: [],
      compareEntries: [],
      isCompared: () => false,
      restoreCompare: () => {},
      storeHydrated: false,
      toggleCompare: () => {},
      clearCompare: () => {},
      toast: () => {},
      openCart: () => {},
    };
  }
  return ctx;
}
