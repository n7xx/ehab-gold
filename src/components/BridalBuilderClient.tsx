"use client";

import React, { useMemo, useState } from "react";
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
import type { CatalogItemView } from "@/lib/store-service";
import { useStore } from "./StoreProvider";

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

  const [budgetEgp, setBudgetEgp] = useState(100000);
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
  const [busy, setBusy] = useState(false);

  const budgetMinor = budgetEgp * 100;
  const totalMinor = useMemo(() => boardItems.reduce((a, i) => a + i.priceMinor, 0), [boardItems]);
  const totalWorkMinor = useMemo(() => boardItems.reduce((a, i) => a + i.workmanshipMinor, 0), [boardItems]);
  const diffMinor = budgetMinor - totalMinor;
  const isOver = diffMinor < 0;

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
      const json = await res.json();
      if (res.ok && json.suggestions?.length > 0) {
        setSuggestions(json.suggestions);
        setActiveKey(json.suggestions[0].key);
        setBoardItems(json.suggestions[0].items);
        toast(isAr ? "تم تحديث الاقتراحات مع الحفاظ على القطع المثبّتة" : "Proposals refreshed keeping pinned items", "success");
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
          allowVoting: true,
        }),
      });
      const json = await res.json();
      if (res.ok && json.shareToken) {
        const url = `${window.location.origin}${base}/share/${json.shareToken}`;
        setCreatedShareUrl(url);
        setCreatedToken(json.shareToken);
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
      toast(isAr ? "تم إلغاء رابط المشاركة فورًا — نسختك محفوظة" : "Share link revoked immediately", "warning");
    }
  };

  const handleAddAllToCart = async () => {
    setBusy(true);
    let added = 0;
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
          }),
        });
        if (res.ok) added++;
      }
      await refreshCart();
      toast(
        isAr ? `أُضيفت ${added} قطع متاحة إلى السلة` : `Added ${added} available pieces to bag`,
        "success"
      );
      router.push(`${base}/cart`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container section-tight bridal-page">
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
        <button type="button" className="btn btn-outline btn-sm no-print" onClick={() => window.print()}>
          <Printer size={15} />
          {isAr ? "طباعة ملخص PDF" : "Print Summary PDF"}
        </button>
      </div>

      {initialCatalog.some((i) => i.rateStatus === "demo") && (
        <div className="callout callout-error mb-6" role="status">
          {isAr ? "سعر السوق غير متاح حاليًا، فأسعار التشكيلات غير معروضة كأسعار شراء. حاولي بعد تحديث السوق." : "Live market pricing is unavailable, so suite totals are not purchase prices right now."}
        </div>
      )}

      {/* Controls Bar */}
      <div className="panel bridal-controls no-print">
        <div className="bridal-controls-grid">
          <div className="field">
            <label className="field-label" htmlFor="bridal-budget">
              {isAr ? "الميزانية المستهدفة (ج.م)" : "Target Budget (EGP)"}
            </label>
            <input
              id="bridal-budget"
              type="number"
              className="input tabular bridal-budget-input" inputMode="numeric"
              value={budgetEgp}
              min={10000}
              step={5000}
              onChange={(e) => setBudgetEgp(Number(e.target.value) || 100000)}
            />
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

        <div className="bridal-priorities">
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
      <div className="bridal-proposals no-print">
        {suggestions.map((sg) => (
          <button
            key={sg.key}
            type="button"
            aria-pressed={activeKey === sg.key}
            className={`bridal-proposal ${activeKey === sg.key ? "is-active" : ""}`}
            onClick={() => {
              setActiveKey(sg.key);
              setBoardItems(sg.items);
            }}
          >
            <span className="bridal-proposal-title">{isAr ? sg.titleAr : sg.titleEn}</span>
            <span className="bridal-proposal-reason">{isAr ? sg.reasonAr : sg.reasonEn}</span>
            <bdi className="tabular price-nowrap bridal-proposal-price">{formatMoney(sg.totalMinor, locale)}</bdi>
          </button>
        ))}
      </div>

      {/* Main Board + Sticky Summary */}
      <div className="split-layout bridal-layout">
        <div>
          <h2 className="bridal-board-title">
            {isAr ? `لوحة الاختيار (${boardItems.length} قطع)` : `Your Suite Board (${boardItems.length} pieces)`}
          </h2>
          <div className="bridal-board">
            {boardItems.map((it) => {
              const pinned = Boolean(pinnedIds[it.id]);
              return (
                <div
                  key={it.id}
                  className={`panel bridal-item ${pinned ? "is-pinned" : ""}`}
                >
                  <div className="bridal-item-main">
                    <Image
                      src={it.imageUrl}
                      alt={isAr ? it.nameAr : it.nameEn}
                      className="bridal-item-img"
                     width={84} height={100} />
                    <div>
                      <span className="bridal-item-meta">
                        {isAr ? CAT_LABELS[it.categorySlug as BridalCat]?.[0] ?? it.categorySlug : it.categorySlug} • {it.karat}K
                      </span>
                      <div className="bridal-item-name">{isAr ? it.nameAr : it.nameEn}</div>
                      <div className="bridal-item-price-line">
                        <bdi className="tabular">{formatGrams(it.billableMicroGrams, locale)}</bdi> •{" "}
                        <bdi className="tabular price-nowrap bridal-item-price">{formatMoney(it.priceMinor, locale)}</bdi>
                      </div>
                      <div className="bridal-item-availability">
                        {isAr ? "متاحة بالسيوف" : "In stock • El-Seyouf"}
                      </div>
                    </div>
                  </div>

                  <div className="bridal-item-actions no-print">
                    <button
                      type="button"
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
                      onClick={() => setSwapCat(it.categorySlug)}
                    >
                      <RefreshCw size={14} />
                      {isAr ? "تبديل" : "Swap"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm bridal-action bridal-action--icon"
                      aria-label={isAr ? "حذف القطعة" : "Remove piece"}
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
              <bdi className="tabular price-nowrap font-semibold">{formatMoney(budgetMinor, locale)}</bdi>
            </div>
            <div className="bridal-summary-row bridal-summary-total">
              <span>{isAr ? "إجمالي التشكيلة" : "Suite Total"}</span>
              <bdi className="tabular price-nowrap bridal-summary-total-value">{formatMoney(totalMinor, locale)}</bdi>
            </div>
            <div className="bridal-summary-row">
              <span>{isAr ? "إجمالي المصنعية" : "Total Workmanship"}</span>
              <bdi className="tabular price-nowrap">{formatMoney(totalWorkMinor, locale)}</bdi>
            </div>
            <hr className="divider" />

            {/* Over / Under Alert */}
            {isOver ? (
              <div className="callout callout-error text-sm">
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
              <div className="callout callout-success text-sm">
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

          <div className="bridal-summary-actions no-print">
            <button type="button" className="btn btn-primary w-full" onClick={() => setShareOpen(true)}>
              <Share2 size={16} />
              {isAr ? "احفظي وشاركي مع العيلة" : "Save & Share Privately"}
            </button>
            <button type="button" className="btn btn-dark w-full" disabled={busy || boardItems.length === 0} onClick={handleAddAllToCart}>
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
                return (
                  <div key={cand.id} className="panel bridal-swap-item">
                    <div className="bridal-swap-main">
                      <Image src={cand.imageUrl} alt="" className="bridal-swap-img" width={58} height={70} />
                      <div>
                        <div className="bridal-swap-name">{isAr ? cand.nameAr : cand.nameEn}</div>
                        <div className="bridal-swap-meta tabular">
                          {formatMoney(cand.priceMinor, locale)} • {formatGrams(cand.billableMicroGrams, locale)}
                        </div>
                        <div className={`text-xs font-semibold tabular ${priceDelta > 0 ? "text-burgundy" : "text-emerald"}`}>
                          {priceDelta > 0 ? "+" : ""}{formatMoney(priceDelta, locale)} ({gramDelta > 0 ? "+" : ""}{formatGrams(gramDelta, locale)})
                        </div>
                      </div>
                    </div>
                    <button type="button" className="btn btn-dark btn-sm bridal-action" onClick={() => applySwap(cand)}>
                      {isAr ? "اعتماد البديل" : "Select"}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Share Modal */}
      {shareOpen && (
        <div className="modal-backdrop" onClick={() => setShareOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 className="mb-3">{isAr ? "مشاركة الشبكة بخصوصية" : "Private Family Sharing"}</h3>
            {!createdShareUrl ? (
              <div className="flex-col gap-4">
                <div className="field">
                  <label className="field-label">{isAr ? "عنوان التشكيلة" : "Suite Title"}</label>
                  <input className="input" value={shareTitle} onChange={(e) => setShareTitle(e.target.value)} />
                </div>
                <label className="bridal-check">
                  <input type="checkbox" checked={hidePrices} onChange={(e) => setHidePrices(e.target.checked)} />
                  <span>
                    {isAr
                      ? "إخفاء الأسعار والميزانية من الخادم ومن المعاينات تمامًا"
                      : "Strip prices & budget completely server-side"}
                  </span>
                </label>
                <div className="flex gap-2">
                  <button type="button" className="btn btn-primary" disabled={busy} onClick={handleSaveAndShare}>
                    {isAr ? "إنشاء رابط مشاركة صالح 7 أيام" : "Generate 7-Day Link"}
                  </button>
                  <button type="button" className="btn btn-outline" onClick={() => setShareOpen(false)}>
                    {isAr ? "إلغاء" : "Cancel"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex-col gap-3">
                <div className="callout callout-success text-sm">
                  {hidePrices
                    ? isAr ? "الرابط يخفي الأسعار والميزانية تمامًا في استجابة الخادم." : "Prices & budget are strictly omitted server-side."
                    : isAr ? "الرابط يعرض الأسعار للمدعوين." : "Link displays prices to viewers."}
                </div>
                <input className="input bridal-share-url" readOnly value={createdShareUrl} />
                <div className="flex gap-2 flex-wrap">
                  <button
                    type="button"
                    className="btn btn-dark btn-sm bridal-action"
                    onClick={() => {
                      navigator.clipboard?.writeText(createdShareUrl);
                      toast(isAr ? "تم نسخ الرابط" : "Link copied", "success");
                    }}
                  >
                    <Copy size={14} /> {isAr ? "نسخ الرابط" : "Copy Link"}
                  </button>
                  <a href={createdShareUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm bridal-action">
                    {isAr ? "معاينة كمدعو" : "Preview as Guest"}
                  </a>
                  <button type="button" className="btn btn-danger btn-sm bridal-action" onClick={handleRevokeShare}>
                    {isAr ? "إلغاء الرابط فورًا" : "Revoke Link"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
