"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import { PriceAlertForm } from "./PriceAlertForm";
import { ProductImage as Image } from "./ProductImage";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Pin,
  PinOff,
  RefreshCw,
  Trash2,
  Share2,
  Calendar,
  ShoppingBag,
  Printer,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Sparkles,
} from "lucide-react";
import { formatGrams, formatMoney, type Locale, type MarketCode } from "@/lib/format";
import { parseDecimalInput } from "@/lib/arabic";
import type { CatalogItemView } from "@/lib/store-service";
import { useStore } from "./StoreProvider";
import { buildSharePreview, validatePairCustomization } from "@/lib/ux-integrity";
import { isIllustrativeImage } from "./ProductCard";

type BridalCat = "bands" | "rings" | "necklaces" | "earrings" | "bracelets" | "bangles";

const CAT_LABELS: Record<BridalCat, [string, string]> = {
  bands: ["دبلتان (زوج)", "Wedding Bands (Pair)"],
  rings: ["خاتم خطوبة", "Engagement Ring"],
  necklaces: ["سلسلة / عقد", "Necklace / Chain"],
  earrings: ["حلق", "Earrings"],
  bracelets: ["إسورة", "Bracelet"],
  bangles: ["غويشة / طقم", "Bangles"],
};

interface Suggestion {
  key: string;
  titleAr: string;
  titleEn: string;
  reasonAr: string;
  reasonEn: string;
  items: CatalogItemView[];
  totalMinor: number;
  remainingMinor: number;
  workmanshipMinor: number;
  gramsByKarat: Record<number, number>;
}

export function BridalBuilderClient({
  initialCatalog,
  initialSuggestions,
  marketCode,
  locale,
}: {
  initialCatalog: CatalogItemView[];
  initialSuggestions: Suggestion[];
  marketCode: MarketCode;
  locale: Locale;
}) {
  const isAr = locale === "ar";
  const base = `/${marketCode}/${locale}`;
  const router = useRouter();
  const { refreshCart, toast } = useStore();

  const [budgetInput, setBudgetInput] = useState<string | null>(null);
  const [lastValidBudget, setLastValidBudget] = useState<number | null>(null);
  const [history, setHistory] = useState<Array<{ items: CatalogItemView[]; pinned: Record<string, boolean> }>>([]);
  // Budget handed over locally from the prices page (sessionStorage, never URL).
  const handedBudget = useSyncExternalStore(
    () => () => {},
    () => {
      try {
        const handed = window.sessionStorage.getItem("eg-bridal-budget");
        return handed && Number(handed) > 0 ? Number(handed) : null;
      } catch { return null; }
    },
    () => null
  );
  const parsedBudgetInput = budgetInput === null ? null : parseDecimalInput(budgetInput);
  const budgetInputInvalid = budgetInput !== null && (parsedBudgetInput === null || parsedBudgetInput <= 0);
  // UX-027: an invalid budget never recomputes surfaces from zero; the board
  // stays on the last valid budget and is labelled as such.
  const budgetEgp = budgetInputInvalid
    ? lastValidBudget ?? handedBudget ?? 100000
    : parsedBudgetInput ?? handedBudget ?? 100000;
  const onBudgetChange = (raw: string) => {
    setBudgetInput(raw);
    const parsed = parseDecimalInput(raw);
    if (parsed !== null && parsed > 0) setLastValidBudget(parsed);
  };
  const [taste, setTaste] = useState<"classic" | "oriental" | "soft" | "geometric" | "luxury">("classic");
  const [priorities, setPriorities] = useState<BridalCat[]>(["bands", "rings", "necklaces", "earrings", "bracelets"]);
  const [suggestions, setSuggestions] = useState<Suggestion[]>(initialSuggestions);
  const [activeKey, setActiveKey] = useState(initialSuggestions[0]?.key ?? "balanced");

  // Editable active board items
  const [boardItems, setBoardItems] = useState<CatalogItemView[]>(initialSuggestions[0]?.items ?? []);
  const [pinnedIds, setPinnedIds] = useState<Record<string, boolean>>({});
  const [swapCat, setSwapCat] = useState<string | null>(null);

  // Share modal
  const [shareOpen, setShareOpen] = useState(false);
  const [hidePrices, setHidePrices] = useState(true);
  const [shareTitle, setShareTitle] = useState(isAr ? "شبكتي — اختيارات قصر إيهاب" : "My Shabka — Ehab Gold Picks");
  const [createdShareUrl, setCreatedShareUrl] = useState<string | null>(null);
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [createdExpiresAt, setCreatedExpiresAt] = useState<string | null>(null);
  const [allowVoting, setAllowVoting] = useState(true);
  const [expiresInDays, setExpiresInDays] = useState(7);
  const [printHidePrices, setPrintHidePrices] = useState(true);
  // Pair-band sizes must be chosen before any bulk add (UX-003/DU-FLOW-2).
  const [pairSizes, setPairSizes] = useState({ sizeHis: "", sizeHer: "", engraveHis: "", engraveHer: "" });
  const [pairTouched, setPairTouched] = useState(false);
  const [busy, setBusy] = useState(false);

  const budgetMinor = budgetEgp * 100;
  const totalMinor = useMemo(() => boardItems.reduce((a, i) => a + i.priceMinor, 0), [boardItems]);
  // UX-028: bar is capped visually, the stated percentage is the real one.
  const rawBudgetPct = budgetMinor > 0 ? Math.round((totalMinor / budgetMinor) * 100) : 0;
  const budgetPct = Math.min(100, rawBudgetPct);
  const totalWorkMinor = useMemo(() => boardItems.reduce((a, i) => a + i.workmanshipMinor, 0), [boardItems]);
  const diffMinor = budgetMinor - totalMinor;
  const isOver = diffMinor < 0;
  // UX-029: completeness against the chosen essential categories.
  const coveredCats = priorities.filter((cat) => boardItems.some((i) => i.categorySlug === cat));
  const missingCats = priorities.filter((cat) => !boardItems.some((i) => i.categorySlug === cat));
  const boardPieceCount = boardItems.reduce((a, i) => a + i.pieceCount, 0);
  const pinnedTotalMinor = boardItems.filter((i) => pinnedIds[i.id]).reduce((a, i) => a + i.priceMinor, 0);
  const pinnedOverBudget = pinnedTotalMinor > budgetMinor;
  const pushHistory = () => setHistory((prev) => [...prev.slice(-9), { items: boardItems, pinned: pinnedIds }]);
  const undoBoard = () => {
    const last = history[history.length - 1];
    if (!last) return;
    setHistory((prev) => prev.slice(0, -1));
    setBoardItems(last.items);
    setPinnedIds(last.pinned);
    toast(isAr ? "رجعنا لتشكيلتك اللي قبل التعديل" : "Restored your previous suite", "success");
  };
  const availabilityLabel = (state: CatalogItemView["availabilityState"]) =>
    state === "in_stock" ? (isAr ? "متاحة بالسيوف" : "In stock • El-Seyouf")
    : state === "transfer" ? (isAr ? "تُطلب بالنقل بعد التأكيد" : "Branch transfer after confirmation")
    : state === "made_to_order" ? (isAr ? "تصنيع حسب الطلب" : "Made to order")
    : isAr ? "نفدت مؤقتًا" : "Out of stock";
  const signedMoney = (minor: number) => `${minor > 0 ? "+" : ""}${formatMoney(minor, locale)}`;

  const gramsByKarat = useMemo(() => {
    const map: Record<number, number> = {};
    boardItems.forEach((i) => {
      map[i.karat] = (map[i.karat] ?? 0) + i.billableMicroGrams;
    });
    return map;
  }, [boardItems]);

  const regenerate = async () => {
    setBusy(true);
    try {
      const pinnedMap: Record<string, string> = {};
      boardItems.forEach((it) => {
        if (pinnedIds[it.id]) pinnedMap[it.categorySlug] = it.id;
      });
      const res = await fetch("/api/v1/bridal/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          budgetEgp,
          priorities,
          taste,
          pinnedProductIds: pinnedMap,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.suggestions?.length > 0) {
        pushHistory();
        setSuggestions(json.suggestions);
        setActiveKey(json.suggestions[0].key);
        setBoardItems(json.suggestions[0].items);
        const first = json.suggestions[0];
        toast(
          first.items?.length === 0
            ? isAr ? "لا توجد تشكيلة ضمن السقف الحالي. ارفعي الميزانية أو قللي القطع الأساسية." : "No suite fits the current ceiling. Raise the budget or reduce essential pieces."
            : isAr ? "تم تحديث الاقتراحات مع الحفاظ على القطع المثبّتة" : "Proposals refreshed keeping pinned items",
          first.items?.length === 0 ? "warning" : "success"
        );
      } else {
        // Never keep stale proposals claiming to fit a new budget.
        setSuggestions([]);
        setBoardItems([]);
        toast(isAr ? "تعذر توليد اقتراحات للميزانية الحالية. عدّلي الميزانية وحاولي تاني." : "Could not generate proposals for this budget. Adjust it and retry.", "warning");
      }
    } finally {
      setBusy(false);
    }
  };

  const togglePriority = (cat: BridalCat) => {
    setPriorities((prev) =>
      prev.includes(cat) ? (prev.length > 1 ? prev.filter((c) => c !== cat) : prev) : [...prev, cat]
    );
  };

  const togglePin = (id: string) => {
    setPinnedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const removeItem = (id: string) => {
    pushHistory();
    setBoardItems((prev) => prev.filter((x) => x.id !== id));
  };

  const swapCandidates = useMemo(() => {
    if (!swapCat) return [];
    const current = boardItems.find((i) => i.categorySlug === swapCat);
    return initialCatalog
      .filter((i) => i.categorySlug === swapCat && i.id !== current?.id)
      .sort((a, b) => a.priceMinor - b.priceMinor)
      .slice(0, 8);
  }, [swapCat, boardItems, initialCatalog]);

  const applySwap = (candidate: CatalogItemView) => {
    pushHistory();
    setBoardItems((prev) => prev.map((i) => (i.categorySlug === candidate.categorySlug ? candidate : i)));
    setSwapCat(null);
    const nextTotal = boardItems.reduce(
      (acc, i) => acc + (i.categorySlug === candidate.categorySlug ? candidate.priceMinor : i.priceMinor),
      0
    );
    if (nextTotal > budgetMinor) {
      toast(
        isAr
          ? `تجاوزت الميزانية بمقدار ${formatMoney(nextTotal - budgetMinor, locale)}`
          : `Over budget by ${formatMoney(nextTotal - budgetMinor, locale)}`,
        "warning"
      );
    } else {
      toast(isAr ? "تم استبدال القطعة وتحديث الإجمالي" : "Piece swapped and total updated", "success");
    }
  };

  const handleSaveAndShare = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/v1/bridal/sets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: shareTitle,
          budgetEgp,
          tasteTag: taste,
          items: boardItems.map((i) => ({
            productId: i.id,
            variantId: i.defaultVariantId,
            slug: i.slug,
            nameAr: i.nameAr,
            nameEn: i.nameEn,
            imageUrl: i.imageUrl,
            karat: i.karat,
            categorySlug: i.categorySlug,
          })),
          createShareLink: true,
          hidePrices,
          allowVoting,
          expiresInDays,
        }),
      });
      const json = await res.json();
      if (res.ok && json.shareToken) {
        const url = `${window.location.origin}${base}/share/${json.shareToken}`;
        setCreatedShareUrl(url);
        setCreatedToken(json.shareToken);
        setCreatedExpiresAt(json.expiresAt ?? null);
        toast(isAr ? "تم إنشاء رابط المشاركة الخاص" : "Private share link created", "success");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeShare = async () => {
    if (!createdToken) return;
    const res = await fetch(`/api/v1/share/${createdToken}`, { method: "DELETE" });
    if (res.ok) {
      setCreatedShareUrl(null);
      setCreatedToken(null);
      setCreatedExpiresAt(null);
      toast(isAr ? "تم إلغاء رابط المشاركة فورًا — نسختك محفوظة" : "Share link revoked immediately", "warning");
    }
  };

  const pairItem = boardItems.find((i) => i.isPairBands);
  const pairValidation = pairItem ? validatePairCustomization(pairSizes) : null;

  const handleAddAllToCart = async () => {
    if (pairItem && pairValidation && !pairValidation.ok) {
      setPairTouched(true);
      toast(isAr ? pairValidation.messageAr : pairValidation.messageEn, "warning");
      document.getElementById(pairValidation.field === "sizeHer" ? "bridal-pair-her" : "bridal-pair-his")?.focus();
      return;
    }
    setBusy(true);
    let added = 0;
    const failed: string[] = [];
    try {
      for (const it of boardItems) {
        const res = await fetch("/api/v1/cart", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productId: it.id,
            variantId: it.defaultVariantId,
            unitId: it.defaultUnitId,
            quantity: 1,
            options: it.isPairBands && pairValidation?.ok ? { ...pairValidation.value } : {},
          }),
        });
        if (res.ok) added++;
        else failed.push(isAr ? it.nameAr : it.nameEn);
      }
      await refreshCart();
      if (failed.length === 0) {
        toast(isAr ? `أُضيفت ${added} وحدات بيع إلى السلة` : `Added ${added} sale units to bag`, "success");
        router.push(`${base}/cart`);
      } else {
        toast(
          isAr
            ? `أُضيفت ${added}، وتعذرت إضافة: ${failed.join("، ")}. راجعي التوفر والمقاسات قبل إعادة المحاولة.`
            : `Added ${added}; could not add: ${failed.join(", ")}. Check availability and sizes before retrying.`,
          "warning"
        );
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`container section-tight bridal-page ${printHidePrices ? "print-hide-prices" : ""}`}>
      <div className="section-header">
        <div>
          <span className="eyebrow">{isAr ? "التجربة الرئيسية • قصر إيهاب" : "Signature Builder"}</span>
          <h1 className="section-title">{isAr ? "كوّني شبكتك، قطعة قطعة" : "Build Your Shabka Suite"}</h1>
          <p className="section-subtitle text-sm">
            {isAr
              ? "ابدئي بميزانيتك (مثال: 100,000 ج.م). تثبيت القطعة هنا يخص التصميم فقط ولا يحجزها بالمخزون إلا عند الدفع أو الحجز المؤكد."
              : "Start with your budget (e.g., 100,000 EGP). Pinning locks design choice only—inventory is held at checkout or booking."}
          </p>
        </div>
        <div className="flex-col gap-1 no-print">
          <button type="button" className="btn btn-outline btn-sm" style={{ minHeight: 44 }} onClick={() => window.print()}>
            <Printer size={15} />
            {isAr ? "طباعة ملخص PDF" : "Print Summary PDF"}
          </button>
          <label className="flex items-center gap-2 text-xs text-secondary">
            <input type="checkbox" checked={printHidePrices} onChange={(e) => setPrintHidePrices(e.target.checked)} />
            {isAr ? "إخفاء الأسعار والميزانية من نسخة الطباعة/PDF" : "Hide prices and budget in the print/PDF copy"}
          </label>
        </div>
      </div>

      {initialCatalog.some((i) => i.rateStatus === "demo") && (
        <div className="callout callout-error mb-6" role="status">
          {isAr ? "سعر السوق غير متاح حاليًا، فأسعار التشكيلات غير معروضة كأسعار شراء. حاولي بعد تحديث السوق." : "Live market pricing is unavailable, so suite totals are not purchase prices right now."}
        </div>
      )}

      {/* EG-034/056 guided steps */}
      <ol className="flex gap-2 flex-wrap mb-6 no-print" style={{ listStyle: "none", padding: 0 }} aria-label={isAr ? "خطوات تكوين الشبكة" : "Shabka builder steps"}>
        {[
          ["bridal-step-1", isAr ? "١. الميزانية والذوق" : "1. Budget & taste"],
          ["bridal-step-2", isAr ? "٢. القطع الأساسية" : "2. Essential pieces"],
          ["bridal-step-3", isAr ? "٣. قارني وعدّلي" : "3. Compare & adjust"],
          ["bridal-step-4", isAr ? "٤. احفظي أو احجزي تجربة" : "4. Save or book try-on"],
        ].map(([id, label]) => (
          <li key={id}>
            <button type="button" className="tab-pill" onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" })}>
              {label}
            </button>
          </li>
        ))}
      </ol>

      {/* Controls Bar */}
      <div className="panel bridal-controls no-print" id="bridal-step-1">
        <div className="bridal-controls-grid">
          <div className="field">
            <label className="field-label" htmlFor="bridal-budget">
              {isAr ? "الميزانية المستهدفة (ج.م)" : "Target Budget (EGP)"}
            </label>
            <input
              id="bridal-budget"
              type="text"
              className="input tabular bridal-budget-input" inputMode="decimal"
              value={budgetInput ?? String(budgetEgp)}
              aria-invalid={budgetInputInvalid}
              aria-describedby={budgetInputInvalid ? "bridal-budget-error" : undefined}
              onChange={(e) => onBudgetChange(e.target.value)}
            />
            {budgetInputInvalid && (
              <p id="bridal-budget-error" className="field-error" role="alert">
                {isAr
                  ? `الميزانية غير صالحة. العرض الحالي لسه على آخر ميزانية صحيحة ${formatMoney(budgetMinor, locale)} ومش هيتحدث لحد ما تكتبي رقمًا موجبًا.`
                  : `Invalid budget. The board still uses your last valid budget ${formatMoney(budgetMinor, locale)} until you enter a positive number.`}
              </p>
            )}
          </div>

          <div className="field">
            <label className="field-label" htmlFor="bridal-taste">{isAr ? "الذوق المفضل" : "Preferred Style"}</label>
            <select id="bridal-taste" className="select" value={taste} onChange={(e) => setTaste(e.target.value as typeof taste)}>
              <option value="classic">{isAr ? "كلاسيك أنيق" : "Classic"}</option>
              <option value="oriental">{isAr ? "نقوش شرقية" : "Oriental Filigree"}</option>
              <option value="soft">{isAr ? "ناعم يومي" : "Soft & Minimal"}</option>
              <option value="geometric">{isAr ? "هندسي عصري" : "Geometric"}</option>
              <option value="luxury">{isAr ? "فخم بارز" : "Luxury Statement"}</option>
            </select>
          </div>

          <div className="field bridal-regen">
            <button type="button" className="btn btn-dark bridal-regen-btn" disabled={busy} onClick={regenerate}>
              <Sparkles size={16} />
              {isAr ? "أعيدي توليد 3 تشكيلات" : "Regenerate 3 Proposals"}
            </button>
          </div>
        </div>

        <div className="bridal-priorities" id="bridal-step-2">
          <div className="bridal-priorities-label">{isAr ? "القطع الأساسية المطلوبة:" : "Essential Pieces:"}</div>
          <div className="tab-pills">
            {(Object.keys(CAT_LABELS) as BridalCat[]).map((cat) => (
              <button
                key={cat}
                type="button"
                aria-pressed={priorities.includes(cat)}
                className={`tab-pill bridal-priority ${priorities.includes(cat) ? "active" : ""}`}
                onClick={() => togglePriority(cat)}
              >
                {isAr ? CAT_LABELS[cat][0] : CAT_LABELS[cat][1]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Proposal Switcher */}
      <div className="bridal-proposals no-print" id="bridal-step-3">
        {suggestions.map((sg) => (
          <button
            key={sg.key}
            type="button"
            aria-pressed={activeKey === sg.key}
            className={`bridal-proposal ${activeKey === sg.key ? "is-active" : ""}`}
            onClick={() => {
              pushHistory();
              setActiveKey(sg.key);
              setBoardItems(sg.items);
            }}
          >
            <span className="bridal-proposal-title">{isAr ? sg.titleAr : sg.titleEn}</span>
            <span className="bridal-proposal-reason">
              {sg.items.length === 0
                ? isAr ? "لا توجد تشكيلة ضمن السقف الحالي." : "No suite fits the current ceiling."
                : sg.totalMinor > budgetMinor
                  ? isAr ? `تتجاوز الميزانية الحالية بمقدار ${formatMoney(sg.totalMinor - budgetMinor, locale)} — أعيدي التوليد أو ارفعي السقف.` : `Exceeds the current budget by ${formatMoney(sg.totalMinor - budgetMinor, locale)} — regenerate or raise the ceiling.`
                  : isAr ? sg.reasonAr : sg.reasonEn}
            </span>
            <span className="text-xs text-muted">
              {(() => {
                const covered = priorities.filter((cat) => sg.items.some((i) => i.categorySlug === cat));
                const missing = priorities.filter((cat) => !sg.items.some((i) => i.categorySlug === cat));
                return isAr
                  ? `اكتمال ${covered.length}/${priorities.length} فئات أساسية${missing.length ? ` — ناقص: ${missing.map((c) => CAT_LABELS[c][0]).join("، ")}` : " — كاملة"} • ${sg.items.length} وحدات بيع / ${sg.items.reduce((a, i) => a + i.pieceCount, 0)} قطعة`
                  : `Completeness ${covered.length}/${priorities.length} essential categories${missing.length ? ` — missing: ${missing.map((c) => CAT_LABELS[c][1]).join(", ")}` : " — complete"} • ${sg.items.length} sale units / ${sg.items.reduce((a, i) => a + i.pieceCount, 0)} pieces`;
              })()}
            </span>
            <bdi className="tabular price-nowrap bridal-proposal-price print-price">{formatMoney(sg.totalMinor, locale)}</bdi>
          </button>
        ))}
      </div>

      {suggestions.length > 1 && (
        <div className="data-table-wrap mb-6 no-print">
          <table className="data-table">
            <caption className="text-xs text-muted" style={{ textAlign: "start", padding: 8 }}>
              {isAr ? "مقارنة الاقتراحات: الإجمالي والمصنعية والجرامات والمتبقي من ميزانيتك" : "Proposal comparison: total, workmanship, grams, remaining budget"}
            </caption>
            <thead>
              <tr>
                <th>{isAr ? "الاقتراح" : "Proposal"}</th>
                <th>{isAr ? "الإجمالي" : "Total"}</th>
                <th>{isAr ? "المصنعية" : "Workmanship"}</th>
                <th>{isAr ? "الجرامات" : "Grams"}</th>
                <th>{isAr ? "المتبقي" : "Remaining"}</th>
              </tr>
            </thead>
            <tbody>
              {suggestions.map((sg) => (
                <tr key={sg.key}>
                  <td className="font-semibold">{isAr ? sg.titleAr : sg.titleEn}</td>
                  <td className="tabular font-bold">{formatMoney(sg.totalMinor, locale)}</td>
                  <td className="tabular">{formatMoney(sg.workmanshipMinor, locale)}</td>
                  <td className="tabular">{formatGrams(Object.values(sg.gramsByKarat).reduce((a, b) => a + b, 0), locale)}</td>
                  <td className="tabular" style={{ color: budgetMinor - sg.totalMinor < 0 ? "#982F37" : undefined, fontWeight: 600 }}>
                    {signedMoney(budgetMinor - sg.totalMinor)}
                    {budgetMinor - sg.totalMinor < 0 ? (isAr ? " تجاوز" : " over") : (isAr ? " متبقي" : " left")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Main Board + Sticky Summary */}
      <div className="split-layout bridal-layout">
        <div>
          <h2 className="bridal-board-title">
            {isAr
              ? `لوحة الاختيار (${boardItems.length} وحدات بيع / ${boardPieceCount} قطعة فعلية)`
              : `Your Suite Board (${boardItems.length} sale units / ${boardPieceCount} physical pieces)`}
          </h2>
          <p className="text-sm text-secondary" role="status">
            {isAr
              ? `اكتمال الفئات الأساسية ${coveredCats.length}/${priorities.length}${missingCats.length ? ` — ناقص: ${missingCats.map((c) => CAT_LABELS[c][0]).join("، ")}. دي مش خطة كاملة لحد ما تتغطى.` : " — كل الفئات الأساسية متغطية."}`
              : `Essential completeness ${coveredCats.length}/${priorities.length}${missingCats.length ? ` — missing: ${missingCats.map((c) => CAT_LABELS[c][1]).join(", ")}. Not a complete plan yet.` : " — all essentials covered."}`}
          </p>
          {history.length > 0 && (
            <button type="button" className="btn btn-outline btn-sm mb-4" style={{ minHeight: 44 }} onClick={undoBoard}>
              {isAr ? "تراجع عن آخر تعديل" : "Undo last change"}
            </button>
          )}
          {pinnedOverBudget && (
            <div className="callout callout-error mb-4" role="alert">
              {isAr
                ? `القطع المثبّتة لوحدها ${formatMoney(pinnedTotalMinor, locale)} وتتجاوز الميزانية بمقدار ${formatMoney(pinnedTotalMinor - budgetMinor, locale)}. فكّي تثبيت قطعة واحدة على الأقل أو ارفعي السقف؛ مش هنغيّر اختيارك تلقائيًا.`
                : `Pinned pieces alone total ${formatMoney(pinnedTotalMinor, locale)}, exceeding the budget by ${formatMoney(pinnedTotalMinor - budgetMinor, locale)}. Unpin at least one or raise the ceiling; we will not change your picks automatically.`}
            </div>
          )}
          <div className="bridal-board">
            {boardItems.map((it) => {
              const pinned = Boolean(pinnedIds[it.id]);
              return (
                <div
                  key={it.id}
                  className={`panel bridal-item ${pinned ? "is-pinned" : ""}`}
                >
                  <div className="bridal-item-main">
                    <span style={{ position: "relative", display: "inline-block" }}>
                      <Image
                        src={it.imageUrl}
                        alt={isIllustrativeImage(it.imageUrl)
                          ? isAr ? `صورة توضيحية: ${it.nameAr}` : `Illustrative photo: ${it.nameEn}`
                          : isAr ? it.nameAr : it.nameEn}
                        className="bridal-item-img"
                       width={84} height={100} />
                      {isIllustrativeImage(it.imageUrl) && (
                        <span className="badge badge-illustrative product-illustrative" style={{ fontSize: 10 }}>
                          {isAr ? "توضيحية" : "Illustrative"}
                        </span>
                      )}
                    </span>
                    <div>
                      <span className="bridal-item-meta">
                        {isAr ? CAT_LABELS[it.categorySlug as BridalCat]?.[0] ?? it.categorySlug : it.categorySlug} • {it.karat}K
                      </span>
                      <div className="bridal-item-name">{isAr ? it.nameAr : it.nameEn}</div>
                      <div className="bridal-item-price-line">
                        <bdi className="tabular">{formatGrams(it.billableMicroGrams, locale)}</bdi> •{" "}
                        <bdi className="tabular price-nowrap bridal-item-price print-price">{formatMoney(it.priceMinor, locale)}</bdi>
                      </div>
                      <div className="bridal-item-availability">
                        {availabilityLabel(it.availabilityState)}
                      </div>
                    </div>
                  </div>

                  <div className="bridal-item-actions no-print">
                    <button
                      type="button"
                      title={isAr ? "تثبيت التصميم فقط، لا يحجز القطعة بالمخزون" : "Locks the design choice only; does not reserve stock"}
                      aria-label={pinned ? (isAr ? `إلغاء تثبيت ${it.nameAr}` : `Unpin ${it.nameEn}`) : (isAr ? `تثبيت تصميم ${it.nameAr} فقط، بدون حجز مخزون` : `Pin design of ${it.nameEn} only, no stock reservation`)}
                      aria-pressed={pinned}
                      className={`btn btn-sm bridal-action ${pinned ? "btn-dark" : "btn-outline"}`}
                      onClick={() => togglePin(it.id)}
                    >
                      {pinned ? <PinOff size={14} /> : <Pin size={14} />}
                      {pinned ? (isAr ? "مثبّتة" : "Pinned") : (isAr ? "تثبيت" : "Pin")}
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm bridal-action"
                      style={{ minHeight: 44 }}
                      aria-label={isAr ? `تبديل ${it.nameAr}` : `Swap ${it.nameEn}`}
                      onClick={() => setSwapCat(it.categorySlug)}
                    >
                      <RefreshCw size={14} />
                      {isAr ? "تبديل" : "Swap"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm bridal-action bridal-action--icon" style={{ minHeight: 44, minWidth: 44 }}
                      aria-label={isAr ? `حذف ${it.nameAr} من التشكيلة` : `Remove ${it.nameEn} from suite`}
                      onClick={() => removeItem(it.id)}
                    >
                      <Trash2 size={14} color="#982F37" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Sticky Live Summary */}
        <aside className="sticky-summary panel bridal-summary">
          <h3 className="bridal-summary-title">{isAr ? "ملخص الشبكة اللحظي" : "Live Suite Summary"}</h3>
          <div className="bridal-summary-rows">
            <div className="bridal-summary-row">
              <span>{isAr ? "الميزانية المحددة" : "Budget"}</span>
              <bdi className="tabular price-nowrap font-semibold print-price">{formatMoney(budgetMinor, locale)}</bdi>
            </div>
            <div
              role="progressbar"
              aria-valuenow={budgetPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={isAr ? `استخدمت ${rawBudgetPct}% من الميزانية` : `${rawBudgetPct}% of budget used`}
              aria-valuetext={isAr ? `${rawBudgetPct}% من الميزانية` : `${rawBudgetPct}% of budget`}
              style={{ height: 10, borderRadius: 999, background: "var(--ivory)", border: "1px solid var(--border)", overflow: "hidden" }}
            >
              <div style={{ width: `${budgetPct}%`, height: "100%", background: isOver ? "#982F37" : "#79531D" }} />
            </div>
            <div className="text-xs text-muted print-price">
              {isAr
                ? `${rawBudgetPct}% من ميزانيتك${rawBudgetPct > 100 ? ` — يعني تجاوز بمقدار ${formatMoney(Math.abs(diffMinor), locale)}` : ""}`
                : `${rawBudgetPct}% of your budget${rawBudgetPct > 100 ? ` — over by ${formatMoney(Math.abs(diffMinor), locale)}` : ""}`}
            </div>
            <div className="bridal-summary-row">
              <span>{isAr ? "المتبقي بإشارة (+/-)" : "Signed remainder (+/-)"}</span>
              <bdi className="tabular font-semibold print-price" style={{ color: isOver ? "#982F37" : undefined }}>{signedMoney(diffMinor)}</bdi>
            </div>
            <div className="bridal-summary-row">
              <span>{isAr ? "اكتمال الفئات" : "Category completeness"}</span>
              <bdi className="tabular font-semibold">{coveredCats.length}/{priorities.length}</bdi>
            </div>
            <div className="bridal-summary-row bridal-summary-total">
              <span>{isAr ? "إجمالي التشكيلة" : "Suite Total"}</span>
              <bdi className="tabular price-nowrap bridal-summary-total-value print-price">{formatMoney(totalMinor, locale)}</bdi>
            </div>
            <div className="bridal-summary-row">
              <span>{isAr ? "إجمالي المصنعية" : "Total Workmanship"}</span>
              <bdi className="tabular price-nowrap print-price">{formatMoney(totalWorkMinor, locale)}</bdi>
            </div>
            <hr className="divider" />

            {/* Over / Under Alert */}
            {isOver ? (
              <div className="callout callout-error text-sm print-price">
                <AlertTriangle size={18} style={{ flexShrink: 0 }} />
                <div>
                  <strong>{isAr ? "تجاوزت الميزانية!" : "Over Budget!"}</strong>
                  <div className="tabular">
                    {isAr
                      ? `الزيادة الحالية: ${formatMoney(Math.abs(diffMinor), locale)} — بدّلي قطعة غير مثبّتة للعودة للسقف.`
                      : `Exceeded by ${formatMoney(Math.abs(diffMinor), locale)}. Swap an unpinned piece to stay within budget.`}
                  </div>
                </div>
              </div>
            ) : (
              <div className="callout callout-success text-sm print-price">
                <CheckCircle2 size={18} style={{ flexShrink: 0 }} />
                <div>
                  <strong>{isAr ? "ضمن ميزانيتك!" : "Within Budget!"}</strong>
                  <div className="tabular">
                    {isAr
                      ? `المتبقي: ${formatMoney(diffMinor, locale)}`
                      : `Remaining: ${formatMoney(diffMinor, locale)}`}
                  </div>
                </div>
              </div>
            )}

            <div className="bridal-grams">
              <div className="bridal-grams-label">{isAr ? "الأوزان حسب كل عيار منفصلًا:" : "Net Gold Weight by Karat:"}</div>
              {Object.entries(gramsByKarat).map(([k, mg]) => (
                <div key={k} className="bridal-summary-row bridal-grams-row">
                  <span>{isAr ? `عيار ${k}` : `${k}K`}</span>
                  <bdi className="tabular font-semibold">{formatGrams(mg, locale)}</bdi>
                </div>
              ))}
            </div>
            <div className="bridal-summary-branch">
              {isAr ? "الفرع المطلوب: فرع السيوف (1 فرع)" : "Branch needed: El-Seyouf (1 branch)"}
            </div>
          </div>

          <div className="bridal-summary-actions no-print" id="bridal-step-4">
            <button type="button" className="btn btn-primary w-full" onClick={() => setShareOpen(true)}>
              <Share2 size={16} />
              {isAr ? "احفظي وشاركي مع العيلة" : "Save & Share Privately"}
            </button>
            {pairItem && (
              <div className="panel-ivory" style={{ padding: 12 }}>
                <div className="font-semibold text-sm mb-2">
                  {isAr ? `مقاسا زوج الدبل قبل الإضافة الجماعية — ${pairItem.nameAr}` : `Pair band sizes before bulk add — ${pairItem.nameEn}`}
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <div className="field">
                    <label className="field-label text-xs" htmlFor="bridal-pair-his">{isAr ? "مقاس الدبلة الأولى" : "Band 1 size"}</label>
                    <input id="bridal-pair-his" className="input tabular" inputMode="decimal" placeholder={isAr ? "مثال ٢٠" : "e.g. 20"}
                      aria-invalid={Boolean(pairTouched && pairValidation && !pairValidation.ok && pairValidation.field === "sizeHis")}
                      value={pairSizes.sizeHis} onChange={(e) => setPairSizes((v) => ({ ...v, sizeHis: e.target.value }))} />
                  </div>
                  <div className="field">
                    <label className="field-label text-xs" htmlFor="bridal-pair-her">{isAr ? "مقاس الدبلة الثانية" : "Band 2 size"}</label>
                    <input id="bridal-pair-her" className="input tabular" inputMode="decimal" placeholder={isAr ? "مثال ١٥" : "e.g. 15"}
                      aria-invalid={Boolean(pairTouched && pairValidation && !pairValidation.ok && pairValidation.field === "sizeHer")}
                      value={pairSizes.sizeHer} onChange={(e) => setPairSizes((v) => ({ ...v, sizeHer: e.target.value }))} />
                  </div>
                  <div className="field">
                    <label className="field-label text-xs" htmlFor="bridal-engrave-his">{isAr ? "نقش الأولى (اختياري)" : "Engraving 1 (optional)"}</label>
                    <input id="bridal-engrave-his" className="input" value={pairSizes.engraveHis}
                      onChange={(e) => setPairSizes((v) => ({ ...v, engraveHis: e.target.value }))} />
                  </div>
                  <div className="field">
                    <label className="field-label text-xs" htmlFor="bridal-engrave-her">{isAr ? "نقش الثانية (اختياري)" : "Engraving 2 (optional)"}</label>
                    <input id="bridal-engrave-her" className="input" value={pairSizes.engraveHer}
                      onChange={(e) => setPairSizes((v) => ({ ...v, engraveHer: e.target.value }))} />
                  </div>
                </div>
                <p className="text-xs text-muted mt-2" style={{ marginBottom: 0 }}>
                  {isAr ? "مقاس صحيح أو نص مقاس بين 14 و22 لكل دبلة. من غير المقاسين الإضافة الجماعية متوقفة، ومش هنخمّن مقاسًا." : "Whole or half sizes 14–22 for each band. Bulk add stays blocked without both; we never guess a size."}
                </p>
                {pairTouched && pairValidation && !pairValidation.ok && (
                  <p className="field-error" role="alert">{isAr ? pairValidation.messageAr : pairValidation.messageEn}</p>
                )}
              </div>
            )}
            <button type="button" className="btn btn-dark w-full" disabled={busy || boardItems.length === 0 || isOver} onClick={handleAddAllToCart}>
              <ShoppingBag size={16} />
              {isAr ? "أضيفي المتاح للسلة" : "Add Available to Bag"}
            </button>
            <Link
              href={`${base}/book?service=bridal_tryon`}
              className="btn btn-outline w-full"
            >
              <Calendar size={16} />
              {isAr ? "احجزي تجربة المجموعة بالسيوف" : "Book Suite Try-On"}
            </Link>
            {(boardItems.length === 0 || isOver) && (
              <p className="text-xs text-muted" role="status" style={{ margin: 0 }}>
                {boardItems.length === 0
                  ? isAr ? "لا توجد تشكيلة ضمن السقف الحالي، فإضافة السلة متوقفة حتى ترفعي الميزانية أو تقللي القطع الأساسية ثم تعيدي التوليد." : "No suite fits the current ceiling, so adding to bag is paused until you raise the budget or reduce essential pieces and regenerate."
                  : isAr ? "إضافة السلة متوقفة لأن التشكيلة تتجاوز الميزانية الحالية. بدّلي قطعة أو ارفعي السقف." : "Adding to bag is paused because the suite exceeds the current budget. Swap a piece or raise the ceiling."}
              </p>
            )}
            <p className="text-xs text-muted" style={{ margin: 0 }}>
              {isAr
                ? "الحجز: اختاري اليوم والوقت بتوقيت القاهرة في الخطوة التالية، وراجعي مدة الجلسة وسياسة الإلغاء المعروضة هناك قبل التأكيد. التثبيت هنا لا يحجز القطع بالمخزون."
                : "Booking: pick a day and time (Cairo time) next, and review session length and cancellation policy shown there before confirming. Pinning here does not reserve stock."}
            </p>
            <details>
              <summary className="text-sm font-semibold" style={{ cursor: "pointer" }}>
                {isAr ? "بلغني لما الشبكة دي تدخل ميزانيتي" : "Alert me when this suite enters my budget"}
              </summary>
              <div className="mt-2">
                <PriceAlertForm
                  locale={locale}
                  target={{
                    type: "bridal",
                    label: isAr ? "شبكتي المحفوظة" : "My saved shabka",
                    variantLabel: boardItems.map((i) => i.skuPrefix).join(", "),
                    currentMinor: totalMinor,
                    defaultThresholdMinor: budgetMinor,
                  }}
                />
              </div>
            </details>
          </div>
        </aside>
      </div>

      {/* Swap Modal with Live Delta Impact */}
      {swapCat && (
        <div className="modal-backdrop" onClick={() => setSwapCat(null)}>
          <div className="modal-card bridal-swap-modal" onClick={(e) => e.stopPropagation()}>
            <div className="bridal-modal-head">
              <h3 style={{ margin: 0 }}>{isAr ? "اختاري بديلًا وشاهدي فرق السعر" : "Pick a Replacement & Preview Delta"}</h3>
              <button type="button" className="btn btn-outline btn-sm bridal-action" onClick={() => setSwapCat(null)}>
                {isAr ? "إغلاق" : "Close"}
              </button>
            </div>
            <div className="bridal-swap-list">
              {swapCandidates.map((cand) => {
                const current = boardItems.find((i) => i.categorySlug === swapCat);
                const priceDelta = cand.priceMinor - (current?.priceMinor ?? 0);
                const gramDelta = cand.billableMicroGrams - (current?.billableMicroGrams ?? 0);
                const workDelta = cand.workmanshipMinor - (current?.workmanshipMinor ?? 0);
                const resultingTotal = totalMinor + priceDelta;
                return (
                  <div key={cand.id} className="panel bridal-swap-item">
                    <div className="bridal-swap-main">
                      <span style={{ position: "relative", display: "inline-block" }}>
                        <Image src={cand.imageUrl}
                          alt={isIllustrativeImage(cand.imageUrl)
                            ? isAr ? `صورة توضيحية: ${cand.nameAr}` : `Illustrative photo: ${cand.nameEn}`
                            : isAr ? cand.nameAr : cand.nameEn}
                          className="bridal-swap-img" width={58} height={70} />
                        {isIllustrativeImage(cand.imageUrl) && (
                          <span className="badge badge-illustrative product-illustrative" style={{ fontSize: 9 }}>
                            {isAr ? "توضيحية" : "Illustrative"}
                          </span>
                        )}
                      </span>
                      <div>
                        <div className="bridal-swap-name">{isAr ? cand.nameAr : cand.nameEn}</div>
                        <div className="bridal-swap-meta tabular">
                          {formatMoney(cand.priceMinor, locale)} • {formatGrams(cand.billableMicroGrams, locale)}
                        </div>
                        <div className={`text-xs font-semibold tabular ${priceDelta > 0 ? "text-burgundy" : "text-emerald"}`}>
                          {signedMoney(priceDelta)} ({gramDelta > 0 ? "+" : ""}{formatGrams(gramDelta, locale)})
                        </div>
                        <div className="text-xs text-muted tabular">
                          {isAr
                            ? `عيار ${cand.karat} • مصنعية ${signedMoney(workDelta)} • ${availabilityLabel(cand.availabilityState)} • الإجمالي بعد التبديل ${formatMoney(resultingTotal, locale)} (${resultingTotal > budgetMinor ? `تجاوز ${formatMoney(resultingTotal - budgetMinor, locale)}` : `متبقي ${formatMoney(budgetMinor - resultingTotal, locale)}`})`
                            : `${cand.karat}K • workmanship ${signedMoney(workDelta)} • ${availabilityLabel(cand.availabilityState)} • total after swap ${formatMoney(resultingTotal, locale)} (${resultingTotal > budgetMinor ? `over by ${formatMoney(resultingTotal - budgetMinor, locale)}` : `${formatMoney(budgetMinor - resultingTotal, locale)} left`})`}
                        </div>
                      </div>
                    </div>
                    <button type="button" className="btn btn-dark btn-sm bridal-action" style={{ minHeight: 44 }}
                      aria-label={isAr ? `اعتماد ${cand.nameAr} بديلًا` : `Select ${cand.nameEn} as replacement`}
                      onClick={() => applySwap(cand)}>
                      {isAr ? "اعتماد البديل" : "Select"}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Share Modal: preview exactly what guests see before creating */}
      {shareOpen && (() => {
        const preview = buildSharePreview(
          boardItems.map((i) => ({
            productId: i.id, nameAr: i.nameAr, nameEn: i.nameEn,
            imageUrl: i.imageUrl, karat: i.karat, priceMinor: i.priceMinor,
          })),
          { hidePrices, budgetMinor, allowVoting, expiresInDays }
        );
        return (
        <div className="modal-backdrop" onClick={() => setShareOpen(false)}>
          <div className="modal-card" role="dialog" aria-modal="true"
            aria-label={isAr ? "مشاركة الشبكة بخصوصية" : "Private family sharing"}
            style={{ maxHeight: "92vh", overflowY: "auto" }}
            onClick={(e) => e.stopPropagation()}>
            <h3 className="mb-3">{isAr ? "مشاركة الشبكة بخصوصية" : "Private Family Sharing"}</h3>
            {!createdShareUrl ? (
              <div className="flex-col gap-4">
                <div className="field">
                  <label className="field-label" htmlFor="share-title">{isAr ? "عنوان التشكيلة" : "Suite Title"}</label>
                  <input id="share-title" className="input" value={shareTitle} onChange={(e) => setShareTitle(e.target.value)} />
                </div>
                <label className="bridal-check">
                  <input type="checkbox" checked={hidePrices} onChange={(e) => setHidePrices(e.target.checked)} />
                  <span>
                    {isAr
                      ? "إخفاء الأسعار والميزانية من رابط المشاركة ومن المعاينة تمامًا (تُحذف من بيانات الخادم، مش بس من العرض)"
                      : "Hide prices and budget from the share link and preview completely (removed from the server payload, not just unrendered)"}
                  </span>
                </label>
                <label className="bridal-check">
                  <input type="checkbox" checked={allowVoting} onChange={(e) => setAllowVoting(e.target.checked)} />
                  <span>
                    {isAr
                      ? "السماح للمدعوين بالتصويت على القطعة المفضلة (عرض وتصويت فقط، لا تعديل على تشكيلتك)"
                      : "Let guests vote for a favorite (read and vote only, never edit your suite)"}
                  </span>
                </label>
                <div className="field">
                  <label className="field-label" htmlFor="share-expiry">{isAr ? "صلاحية الرابط" : "Link expiry"}</label>
                  <select id="share-expiry" className="select" value={expiresInDays}
                    onChange={(e) => setExpiresInDays(Number(e.target.value))}>
                    <option value={1}>{isAr ? "يوم واحد" : "1 day"}</option>
                    <option value={7}>{isAr ? "7 أيام" : "7 days"}</option>
                    <option value={30}>{isAr ? "30 يومًا" : "30 days"}</option>
                  </select>
                  <span className="text-xs text-muted">
                    {isAr ? "بعد الانتهاء أو الإلغاء اليدوي الرابط يقف فورًا ونسختك الأصلية تفضل محفوظة." : "After expiry or manual revoke the link stops immediately; your original copy stays saved."}
                  </span>
                </div>
                <div className="panel-ivory" style={{ padding: 12 }} aria-label={isAr ? "معاينة ما سيراه المدعوون" : "Preview of what guests will see"}>
                  <div className="font-semibold text-sm mb-2">
                    {isAr ? "معاينة المدعو قبل إنشاء الرابط" : "Guest preview before creating the link"}
                  </div>
                  <div className="text-sm font-bold">{shareTitle}</div>
                  <div className="text-xs text-muted mb-2">
                    {preview.hidePrices
                      ? isAr ? "الأسعار والميزانية مخفية" : "Prices and budget hidden"
                      : isAr ? `الميزانية ظاهرة: ${formatMoney(preview.budgetMinor ?? 0, locale)}` : `Budget shown: ${formatMoney(preview.budgetMinor ?? 0, locale)}`}
                    {" • "}
                    {preview.allowVoting
                      ? isAr ? "التصويت مفعّل" : "Voting on"
                      : isAr ? "التصويت متوقف، عرض فقط" : "Voting off, read only"}
                    {" • "}
                    {isAr ? `ينتهي بعد ${preview.expiresInDays} ${preview.expiresInDays === 1 ? "يوم" : "أيام"}` : `Expires in ${preview.expiresInDays} day(s)`}
                  </div>
                  <ul style={{ listStyle: "none", margin: 0, padding: 0 }} className="flex-col gap-2">
                    {preview.items.map((i) => (
                      <li key={i.productId} className="flex items-center gap-2 text-sm">
                        <Image src={i.imageUrl}
                          alt={isIllustrativeImage(i.imageUrl)
                            ? isAr ? `صورة توضيحية: ${i.nameAr}` : `Illustrative photo: ${i.nameEn}`
                            : isAr ? i.nameAr : i.nameEn}
                          width={40} height={48} style={{ objectFit: "cover", borderRadius: 2 }} />
                        <span>
                          {isAr ? i.nameAr : i.nameEn} • {i.karat}K
                          {isIllustrativeImage(i.imageUrl) ? (isAr ? " • صورة توضيحية" : " • Illustrative photo") : ""}
                          {!preview.hidePrices && typeof i.priceMinor === "number"
                            ? ` • ${formatMoney(i.priceMinor, locale)}`
                            : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="text-xs text-muted mt-2" style={{ marginBottom: 0 }}>
                    {isAr ? "لا بيانات شخصية في الرابط، ولا يُرسل لأي حد تلقائيًا. أنت اللي تنسخيه وتبعتيه." : "No personal data in the link, and it is never sent automatically. You copy and send it yourself."}
                  </p>
                </div>
                <div className="flex gap-2 flex-wrap">
                  <button type="button" className="btn btn-primary" style={{ minHeight: 44 }} disabled={busy || boardItems.length === 0} onClick={handleSaveAndShare}>
                    {isAr ? `إنشاء رابط مشاركة صالح ${expiresInDays} ${expiresInDays === 1 ? "يوم" : "أيام"}` : `Generate ${expiresInDays}-day link`}
                  </button>
                  <button type="button" className="btn btn-outline" style={{ minHeight: 44 }} onClick={() => setShareOpen(false)}>
                    {isAr ? "إلغاء" : "Cancel"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex-col gap-3">
                <div className="callout callout-success text-sm" role="status">
                  {hidePrices
                    ? isAr ? "الرابط يخفي الأسعار والميزانية تمامًا في استجابة الخادم." : "Prices & budget are strictly omitted server-side."
                    : isAr ? "الرابط يعرض الأسعار للمدعوين." : "Link displays prices to viewers."}
                  {createdExpiresAt && (
                    <div>
                      {isAr ? "ينتهي في: " : "Expires: "}
                      <bdi>{new Date(createdExpiresAt).toLocaleString(isAr ? "ar-EG" : "en-GB", { timeZone: "Africa/Cairo" })}</bdi>
                      {isAr ? " بتوقيت القاهرة" : " Cairo time"}
                    </div>
                  )}
                  <div>{allowVoting
                    ? isAr ? "التصويت مفعّل للمدعوين، من غير أي تعديل على تشكيلتك." : "Guest voting is on, with no editing of your suite."
                    : isAr ? "التصويت متوقف، الرابط للعرض فقط." : "Voting is off; the link is read only."}</div>
                </div>
                <label className="field-label text-xs" htmlFor="share-url">{isAr ? "رابط المشاركة" : "Share link"}</label>
                <input id="share-url" className="input bridal-share-url" readOnly value={createdShareUrl} />
                <div className="flex gap-2 flex-wrap">
                  <button
                    type="button"
                    className="btn btn-dark btn-sm bridal-action"
                    style={{ minHeight: 44 }}
                    onClick={() => {
                      navigator.clipboard?.writeText(createdShareUrl);
                      toast(isAr ? "تم نسخ الرابط" : "Link copied", "success");
                    }}
                  >
                    <Copy size={14} /> {isAr ? "نسخ الرابط" : "Copy Link"}
                  </button>
                  <a href={createdShareUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm bridal-action" style={{ minHeight: 44 }}>
                    {isAr ? "معاينة كمدعو" : "Preview as Guest"}
                  </a>
                  <button type="button" className="btn btn-danger btn-sm bridal-action" style={{ minHeight: 44 }} onClick={handleRevokeShare}>
                    {isAr ? "إلغاء الرابط فورًا" : "Revoke Link"}
                  </button>
                  <button type="button" className="btn btn-outline btn-sm bridal-action" style={{ minHeight: 44 }} onClick={() => setShareOpen(false)}>
                    {isAr ? "إغلاق" : "Close"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
        );
      })()}
    </div>
  );
}
