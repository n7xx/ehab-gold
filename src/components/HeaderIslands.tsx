"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Search, Heart, ShoppingBag, User, Scale, ChevronDown } from "lucide-react";
import { useStore } from "./StoreProvider";
import type { Locale, MarketCode } from "@/lib/format";
import { preservedQueryString } from "@/lib/ux-integrity";

export function LangDirSync({ locale }: { locale: Locale }) {
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
  }, [locale]);
  return null;
}

/** UX-063: honest offline state. Cached prices keep their own timestamp;
 *  financial actions are guarded in their forms, nothing is queued silently. */
export function OfflineBanner({ isAr }: { isAr: boolean }) {
  const online = useSyncExternalStore(
    (onChange) => {
      window.addEventListener("online", onChange);
      window.addEventListener("offline", onChange);
      return () => {
        window.removeEventListener("online", onChange);
        window.removeEventListener("offline", onChange);
      };
    },
    () => navigator.onLine,
    () => true
  );
  const offline = !online;
  const [since, setSince] = useState<string | null>(null);
  useEffect(() => {
    const mark = () => setSince(new Date().toLocaleTimeString(isAr ? "ar-EG" : "en-GB", { timeZone: "Africa/Cairo" }));
    window.addEventListener("offline", mark);
    return () => window.removeEventListener("offline", mark);
  }, [isAr]);
  if (!offline) return null;
  return (
    <div className="offline-banner" role="status">
      {isAr
        ? `أنت غير متصل${since ? ` من ${since} بتوقيت القاهرة` : ""}. الأسعار المعروضة آخر نسخة وصلتك وبتوقيتها، والإرسال والدفع متوقفين لحد ما الاتصال يرجع.`
        : `You are offline${since ? ` since ${since} Cairo time` : ""}. Prices shown are the last copy you received with its timestamp; sending and payment are paused until the connection returns.`}
    </div>
  );
}

export function SearchIsland({ base, isAr }: { base: string; isAr: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = q.trim();
    setMobileOpen(false);
    router.push(value ? `${base}/search?q=${encodeURIComponent(value)}` : `${base}/shop`);
  };
  return (
    <>
      <form onSubmit={submit} className="header-search-form" role="search">
        <input type="search" className="header-search-input" value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={isAr ? "ابحثي: خاتم ٢١ مقاس ١٧ تحت ٣٠ ألف..." : "Search: 21k ring size 17 under 30k..."}
          aria-label={isAr ? "بحث ذكي في الكتالوج" : "Smart catalog search"} />
        <button type="submit" className="header-search-btn" aria-label={isAr ? "ابحث" : "Search"}>
          <Search size={18} />
        </button>
      </form>
      <button type="button" className="icon-action mobile-search-btn"
        onClick={() => setMobileOpen((v) => !v)} aria-label={isAr ? "بحث" : "Search"}
        aria-expanded={mobileOpen} data-mobile-search="true">
        <Search size={20} />
      </button>
      {mobileOpen && (
        <div className="container mobile-search-row">
          <form onSubmit={submit} className="flex gap-2">
            <input type="search" className="header-search-input" value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label={isAr ? "بحث ذكي في الكتالوج" : "Smart catalog search"}
              placeholder={isAr ? "دبلة عيار ٢١ أو خاتم سوليتر..." : "Search rings and bands..."} autoFocus />
            <button type="submit" className="btn btn-primary btn-sm">{isAr ? "بحث" : "Go"}</button>
          </form>
        </div>
      )}
    </>
  );
}

export function HeaderActions({ base, isAr, marketCode, locale }: {
  base: string; isAr: boolean; marketCode: MarketCode; locale: Locale;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { cartCount, wishlist, compareIds } = useStore();
  const altLocale: Locale = isAr ? "en" : "ar";
  const switchLang = pathname.replace(`/${marketCode}/${locale}`, `/${marketCode}/${altLocale}`) || `/${marketCode}/${altLocale}`;
  return (
    <>
      <Link href={switchLang} className="lang-switch-btn" aria-label="Switch language"
        onClick={(e) => {
          // UX-080: keep variant/service/filter context across locales.
          e.preventDefault();
          router.push(`${switchLang}${preservedQueryString(window.location.search)}`);
        }}>{isAr ? "EN" : "عربي"}</Link>
      <Link href={`${base}/compare`} className="icon-action desktop-only" aria-label={isAr ? `المقارنة، ${compareIds.length} قطعة` : `Compare, ${compareIds.length} pieces`}>
        <Scale size={19} />{compareIds.length > 0 && <span className="action-badge" aria-hidden="true">{compareIds.length}</span>}
      </Link>
      <Link href={`${base}/wishlist`} className="icon-action" aria-label={isAr ? `المفضلة، ${wishlist.length} قطعة محفوظة` : `Wishlist, ${wishlist.length} saved pieces`}>
        <Heart size={19} />{wishlist.length > 0 && <span className="action-badge" aria-hidden="true">{wishlist.length}</span>}
      </Link>
      <Link href={`${base}/account`} className="icon-action desktop-only" aria-label={isAr ? "حسابي" : "Account"}>
        <User size={19} />
      </Link>
      <Link href={`${base}/cart`} className="icon-action" aria-label={isAr ? `السلة، ${cartCount} قطعة` : `Cart, ${cartCount} pieces`}>
        <ShoppingBag size={19} />{cartCount > 0 && <span className="action-badge" aria-hidden="true">{cartCount}</span>}
        <span className="desktop-only">{isAr ? "السلة" : "Bag"}</span>
      </Link>
    </>
  );
}

export function MegaNav({ isAr, label, menuId = "jewelry-mega-menu", menuLabel, children }: {
  isAr: boolean; label: string; menuId?: string; menuLabel?: string; children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(false); triggerRef.current?.focus(); }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open ]);
  return (
    <li ref={rootRef} className="mega-menu-li">
      <button ref={triggerRef} type="button" className="nav-link mega-nav-trigger"
        aria-expanded={open} aria-haspopup="true" aria-controls={menuId}
        onClick={() => setOpen((o) => !o)}>
        {label}<ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && (
        <div id={menuId} className="mega-menu" role="region"
          aria-label={menuLabel ?? (isAr ? "أقسام المشغولات" : "Jewelry categories")}
          onClick={(e) => { if ((e.target as HTMLElement).closest("a")) setOpen(false); }}>
          {children}
        </div>
      )}
    </li>
  );
}

import { Home, LayoutGrid, Sparkles, LayoutList, X } from "lucide-react";
export function MobileNav({ base, isAr }: { base: string; isAr: boolean }) {
  const pathname = usePathname();
  const [servicesOpen, setServicesOpen] = useState(false);
  const servicesBtnRef = useRef<HTMLButtonElement>(null);
  const servicesCloseRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!servicesOpen) return;
    servicesCloseRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setServicesOpen(false); servicesBtnRef.current?.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [servicesOpen]);
  const item = (href: string, active: boolean, icon: React.ReactNode, label: string) => (
    <Link href={href} className={`mobile-nav-item ${active ? "active" : ""}`} aria-current={active ? "page" : undefined}>{icon}<span>{label}</span></Link>
  );
  // UX-013: services by intent, reachable on mobile too — not buried in
  // the footer. Groups mirror the desktop nav and footer exactly.
  const groups: Array<[string, string, Array<[string, string, string]>]> = [
    ["شبكة وهدية", "Bridal & gifts", [
      ["/bridal/builder", "كوّني شبكتك", "Bridal builder"],
      ["/gifts/finder", "مساعد اختيار الهدية", "Gift finder"],
      ["/jewelry/bands", "الدبل والمحابس", "Wedding bands"],
      ["/engraving", "النقش ومعاينته", "Engraving"],
    ]],
    ["سبائك وأسعار وتقييم", "Bullion, prices & valuation", [
      ["/bullion/bars", "السبائك والجنيهات", "Bars & coins"],
      ["/prices", "أسعار الذهب", "Gold prices"],
      ["/calculators/gold", "حاسبة الذهب", "Gold calculator"],
      ["/exchange", "استبدال وتقييم الذهب القديم", "Exchange & valuation"],
    ]],
    ["زيارة ودعم", "Visit & support", [
      ["/book", "احجز زيارة بالسيوف", "Book a visit"],
      ["/size-guide", "دليل المقاسات", "Size guide"],
      ["/certificates/verify", "التحقق من شهادة", "Verify certificate"],
      ["/repairs", "الصيانة وتعديل المقاس", "Repairs & resizing"],
      ["/custom", "تصميم خاص", "Custom design"],
      ["/track", "تتبع طلبك", "Track order"],
      ["/learn", "أدلة شراء الذهب", "Buying guides"],
      ["/contact", "تواصل معنا", "Contact"],
    ]],
  ];
  return (
    <>
      {servicesOpen && (
        <div className="drawer-backdrop" onClick={() => setServicesOpen(false)}>
          <div className="drawer-panel" role="dialog" aria-modal="true"
            aria-label={isAr ? "الخدمات حسب احتياجك" : "Services by intent"}
            onClick={(e) => e.stopPropagation()} style={{ overflowY: "auto" }}>
            <div className="flex items-center justify-between gap-3">
              <h2 style={{ margin: 0, fontSize: "1.15rem" }}>{isAr ? "الخدمات حسب احتياجك" : "Services by intent"}</h2>
              <button ref={servicesCloseRef} type="button" className="btn btn-outline btn-sm" style={{ minHeight: 44, minWidth: 44 }}
                aria-label={isAr ? "إغلاق الخدمات" : "Close services"}
                onClick={() => { setServicesOpen(false); servicesBtnRef.current?.focus(); }}>
                <X size={18} />
              </button>
            </div>
            {groups.map(([gAr, gEn, links]) => (
              <div key={gEn} className="mt-4">
                <h3 className="text-sm font-semibold" style={{ margin: "0 0 6px" }}>{isAr ? gAr : gEn}</h3>
                <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                  {links.map(([href, ar, en]) => (
                    <li key={href}>
                      <Link href={`${base}${href}`} className="btn-link" style={{ display: "block", padding: "10px 0", minHeight: 44 }}
                        onClick={() => setServicesOpen(false)}>
                        {isAr ? ar : en}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
      <nav className="mobile-bottom-nav" aria-label={isAr ? "تنقل الهاتف" : "Mobile navigation"}>
        {item(base, pathname === base, <Home size={19} />, isAr ? "الرئيسية" : "Home")}
        {item(`${base}/shop`, pathname.includes("/shop") || pathname.includes("/jewelry"), <LayoutGrid size={19} />, isAr ? "الأقسام" : "Shop")}
        {item(`${base}/bridal/builder`, pathname.includes("/bridal"), <Sparkles size={19} />, isAr ? "الشبكة" : "Bridal")}
        <button ref={servicesBtnRef} type="button" className="mobile-nav-item"
          aria-haspopup="dialog" aria-expanded={servicesOpen} onClick={() => setServicesOpen(true)}>
          <LayoutList size={19} /><span>{isAr ? "خدمات" : "Services"}</span>
        </button>
        {item(`${base}/account`, pathname.includes("/account"), <User size={19} />, isAr ? "حسابي" : "Account")}
      </nav>
    </>
  );
}
