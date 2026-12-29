"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Search, Heart, ShoppingBag, User, Scale, Globe, ChevronDown } from "lucide-react";
import { useStore } from "./StoreProvider";
import type { Locale, MarketCode } from "@/lib/format";

export function LangDirSync({ locale }: { locale: Locale }) {
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
  }, [locale]);
  return null;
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
              placeholder={isAr ? "دبله ٢١ أو رمز EG-RNG-001..." : "Search rings, bands, SKU..."} autoFocus />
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
  const { cartCount, wishlist, compareIds } = useStore();
  const altLocale: Locale = isAr ? "en" : "ar";
  const altMarket: MarketCode = marketCode === "eg" ? "sa" : "eg";
  const switchLang = pathname.replace(`/${marketCode}/${locale}`, `/${marketCode}/${altLocale}`) || `/${marketCode}/${altLocale}`;
  const switchMarket = pathname.replace(`/${marketCode}/${locale}`, `/${altMarket}/${locale}`) || `/${altMarket}/${locale}`;
  return (
    <>
      <Link href={switchLang} className="lang-switch-btn" aria-label="Switch language">{isAr ? "EN" : "عربي"}</Link>
      <Link href={switchMarket} className="icon-action desktop-only"
        title={isAr ? "تبديل السوق (مصر / السعودية تجريبي)" : "Switch market (EG / SA preview)"}>
        <Globe size={17} /><span>{marketCode.toUpperCase()}</span>
      </Link>
      <Link href={`${base}/compare`} className="icon-action desktop-only" aria-label={isAr ? "المقارنة" : "Compare"}>
        <Scale size={19} />{compareIds.length > 0 && <span className="action-badge">{compareIds.length}</span>}
      </Link>
      <Link href={`${base}/wishlist`} className="icon-action" aria-label={isAr ? "المفضلة" : "Wishlist"}>
        <Heart size={19} />{wishlist.length > 0 && <span className="action-badge">{wishlist.length}</span>}
      </Link>
      <Link href={`${base}/account`} className="icon-action desktop-only" aria-label={isAr ? "حسابي" : "Account"}>
        <User size={19} />
      </Link>
      <Link href={`${base}/cart`} className="icon-action" aria-label={isAr ? "السلة" : "Cart"}>
        <ShoppingBag size={19} />{cartCount > 0 && <span className="action-badge">{cartCount}</span>}
        <span className="desktop-only">{isAr ? "السلة" : "Bag"}</span>
      </Link>
    </>
  );
}

export function MegaNav({ isAr, label, children }: {
  isAr: boolean; label: string; children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) { setOpen(false); triggerRef.current?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open ]);
  return (
    <>
      <li>
        <button ref={triggerRef} type="button" className="nav-link" aria-expanded={open}
          onClick={() => setOpen((o) => !o)}>
          {label}<ChevronDown size={14} />
        </button>
      </li>
      {open && (
        <li className="mega-menu-li">
          <div className="mega-menu" role="region"
            aria-label={isAr ? "أقسام المشغولات" : "Jewelry categories"}
            onClick={(e) => { if ((e.target as HTMLElement).closest("a")) setOpen(false); }}>
            {children}
          </div>
        </li>
      )}
    </>
  );
}

import { Home, LayoutGrid, Sparkles } from "lucide-react";
export function MobileNav({ base, isAr }: { base: string; isAr: boolean }) {
  const pathname = usePathname();
  const item = (href: string, active: boolean, icon: React.ReactNode, label: string) => (
    <Link href={href} className={`mobile-nav-item ${active ? "active" : ""}`}>{icon}<span>{label}</span></Link>
  );
  return (
    <nav className="mobile-bottom-nav" aria-label={isAr ? "تنقل الهاتف" : "Mobile navigation"}>
      {item(base, pathname === base, <Home size={19} />, isAr ? "الرئيسية" : "Home")}
      {item(`${base}/shop`, pathname.includes("/shop") || pathname.includes("/jewelry"), <LayoutGrid size={19} />, isAr ? "الأقسام" : "Shop")}
      {item(`${base}/bridal/builder`, pathname.includes("/bridal"), <Sparkles size={19} />, isAr ? "الشبكة" : "Bridal")}
      {item(`${base}/wishlist`, pathname.includes("/wishlist"), <Heart size={19} />, isAr ? "المفضلة" : "Saved")}
      {item(`${base}/account`, pathname.includes("/account"), <User size={19} />, isAr ? "حسابي" : "Account")}
    </nav>
  );
}
