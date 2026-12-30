"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { trackEvent } from "@/lib/analytics";
const CartDrawer = dynamic(() => import("./CartDrawer").then((m) => m.CartDrawer), { ssr: false });

export interface WishlistItemLocal {
  productId: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  imageUrl: string;
  karat: number;
  priceMinor: number;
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
  isInWishlist: (productId: string) => boolean;
  compareIds: string[];
  /** False until localStorage compare/wishlist have been read (EG-004). */
  storeHydrated: boolean;
  toggleCompare: (productId: string, label?: string) => void;
  clearCompare: () => void;
  toast: (text: string, tone?: ToastMsg["tone"]) => void;
  openCart: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const WL_KEY = "eg_wishlist_v1";
const CMP_KEY = "eg_compare_v1";

export function StoreProvider({ children, locale }: { children: React.ReactNode; locale: "ar" | "en" }) {
  const [cartCount, setCartCount] = useState(0);
  const [wishlist, setWishlist] = useState<WishlistItemLocal[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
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

  const refreshCart = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/cart", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setCartCount(data.count ?? 0);
      }
    } catch {
      // ignore offline
    }
  }, []);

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
          const parsed = JSON.parse(savedCmp);
          if (Array.isArray(parsed)) {
            // Dedupe, drop non-strings, cap at the compare limit so a
            // corrupted or legacy value can never render a false empty
            // compare page while the badge shows items (EG-004).
            setCompareIds([...new Set(parsed.filter((x) => typeof x === "string" && x.length > 0))].slice(0, 4));
          }
        }
      } catch {
        // ignore storage errors
      } finally {
        if (!cancelled) setStoreHydrated(true);
      }
    };
    Promise.resolve().then(() => { if (!cancelled) readStored(); });
    const onStorage = (e: StorageEvent) => {
      if (e.key === CMP_KEY || e.key === WL_KEY) readStored();
    };
    window.addEventListener("storage", onStorage);
    return () => { cancelled = true; window.removeEventListener("storage", onStorage); };
  }, []);

  const toggleWishlist = useCallback(
    (item: Omit<WishlistItemLocal, "listName">, listName = locale === "ar" ? "شبكتي" : "My Shabka") => {
      setWishlist((prev) => {
        const exists = prev.some((x) => x.productId === item.productId);
        const next = exists
          ? prev.filter((x) => x.productId !== item.productId)
          : [{ ...item, listName, savedAt: new Date().toISOString() }, ...prev];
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

  const isInWishlist = useCallback(
    (productId: string) => wishlist.some((x) => x.productId === productId),
    [wishlist]
  );

  const toggleCompare = useCallback(
    (productId: string, label?: string) => {
      setCompareIds((prev) => {
        if (prev.includes(productId)) {
          const next = prev.filter((x) => x !== productId);
          try { localStorage.setItem(CMP_KEY, JSON.stringify(next)); } catch {}
          toast(locale === "ar" ? "تمت الإزالة من المقارنة" : "Removed from compare", "warning");
          return next;
        }
        if (prev.length >= 4) {
          toast(
            locale === "ar" ? "يمكن مقارنة حتى 4 قطع كحد أقصى" : "You can compare up to 4 items",
            "warning"
          );
          return prev;
        }
        const next = [...prev, productId];
        try { localStorage.setItem(CMP_KEY, JSON.stringify(next)); } catch {}
        toast(
          locale === "ar"
            ? `أضيفت للمقارنة (${next.length}/4)${label ? ` — ${label}` : ""}`
            : `Added to compare (${next.length}/4)`,
          "success"
        );
        return next;
      });
    },
    [locale, toast]
  );

  const clearCompare = useCallback(() => {
    setCompareIds([]);
    try { localStorage.setItem(CMP_KEY, "[]"); } catch {}
  }, []);

  return (
    <StoreContext.Provider
      value={{ cartCount, refreshCart, wishlist, toggleWishlist, isInWishlist, compareIds, storeHydrated, toggleCompare, clearCompare, toast, openCart: () => setCartOpen(true) }}
    >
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
      isInWishlist: () => false,
      compareIds: [],
      storeHydrated: false,
      toggleCompare: () => {},
      clearCompare: () => {},
      toast: () => {},
      openCart: () => {},
    };
  }
  return ctx;
}
