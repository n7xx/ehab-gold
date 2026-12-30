"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { parseDecimalInput } from "@/lib/arabic";
import { formatGrams, formatMoney, type Locale, type MarketCode } from "@/lib/format";
import type { CatalogItemView } from "@/lib/store-service";
import { PriceAlertForm } from "@/components/PriceAlertForm";

/** EG-071: prices page as product discovery by karat + budget (actual stock only). */
export function PriceDiscovery({
  items,
  marketCode,
  locale,
}: {
  items: CatalogItemView[];
  marketCode: MarketCode;
  locale: Locale;
}) {
  const isAr = locale === "ar";
  const base = `/${marketCode}/${locale}`;
  const router = useRouter();
  const [karat, setKarat] = useState(21);
  const [budgetStr, setBudgetStr] = useState("30000");
  const [alertFor, setAlertFor] = useState<string | null>(null);

  const budgetEgp = parseDecimalInput(budgetStr);
  const budgetMinor = budgetEgp !== null && budgetEgp > 0 ? Math.round(budgetEgp * 100) : null;

  const matches = useMemo(
    () =>
      items
        .filter((i) => i.availabilityState === "in_stock" && i.karat === karat && i.priceMinor > 0)
        .filter((i) => budgetMinor === null || i.priceMinor <= budgetMinor)
        .sort((a, b) => b.priceMinor - a.priceMinor),
    [items, karat, budgetMinor]
  );
  const shown = matches.slice(0, 3);
  // UX-035: nearest real in-stock piece above the cap, from actual stock.
  const nearestAbove = budgetMinor !== null
    ? items
        .filter((i) => i.availabilityState === "in_stock" && i.karat === karat && i.priceMinor > budgetMinor)
        .sort((a, b) => a.priceMinor - b.priceMinor)[0] ?? null
    : null;

  const goBridal = () => {
    // Budget travels locally only, never in a public/shareable URL.
    try {
      if (budgetEgp) window.sessionStorage.setItem("eg-bridal-budget", String(Math.round(budgetEgp)));
    } catch { /* ignore */ }
    router.push(`${base}/bridal/builder`);
  };

  return (
    <section className="panel mb-6" aria-label={isAr ? "اكتشاف قطع بالعيار والميزانية" : "Discover pieces by karat and budget"}>
      <h2 style={{ fontSize: "1.25rem", marginBottom: 4 }}>
        {isAr ? "شوف قطع حقيقية في حدود ميزانيتك" : "See real pieces within your budget"}
      </h2>
      <p className="text-sm text-secondary mb-4">
        {isAr
          ? "من المخزون المتاح فعلًا، والسعر شامل المصنعية والتكاليف الإلزامية المعروفة. التوصيل غير محسوب هنا ويظهر قبل الدفع إن اخترته."
          : "From actual available stock; price includes workmanship and known mandatory costs. Delivery is not included here and shows before payment if chosen."}
      </p>
      <div className="flex gap-3 flex-wrap items-end mb-4">
        <div className="field">
          <label className="field-label" htmlFor="discovery-karat">{isAr ? "العيار" : "Karat"}</label>
          <select id="discovery-karat" className="select" value={karat} onChange={(e) => setKarat(Number(e.target.value))}>
            <option value={21}>{isAr ? "عيار 21" : "21K"}</option>
            <option value={18}>{isAr ? "عيار 18" : "18K"}</option>
            <option value={24}>{isAr ? "عيار 24" : "24K"}</option>
            <option value={14}>{isAr ? "عيار 14" : "14K"}</option>
          </select>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="discovery-budget">{isAr ? "ميزانيتك كام؟ (ج.م)" : "Your budget (EGP)"}</label>
          <input id="discovery-budget" className="input tabular" inputMode="decimal" value={budgetStr}
            onChange={(e) => setBudgetStr(e.target.value)} aria-invalid={budgetStr.trim() !== "" && budgetMinor === null} aria-describedby="discovery-budget-hint" />
          <span id="discovery-budget-hint" className="text-xs text-muted">{isAr ? "يقبل ٣٠٠٠٠ أو 30000. اتركها فاضية لعرض كل العيار." : "Leave empty to see all of this karat."}</span>
        </div>
        <Link href={`${base}/shop?karat=${karat}${budgetEgp ? `&maxPrice=${Math.round(budgetEgp)}` : ""}`} className="btn btn-dark btn-sm">
          {isAr ? `شوف كل عيار ${karat}` : `See all ${karat}K`}
        </Link>
        <button type="button" className="btn btn-outline btn-sm" onClick={goBridal}>
          {isAr ? "كوّني شبكتك بنفس الميزانية" : "Build your shabka with this budget"}
        </button>
        <Link href={`${base}/bullion/compare`} className="btn btn-outline btn-sm">
          {isAr ? "قارن تكلفة جرام السبائك" : "Compare bullion per-gram cost"}
        </Link>
      </div>

      {budgetStr.trim() !== "" && budgetMinor === null ? (
        <div className="callout callout-error text-sm" role="alert">
          {isAr ? "الميزانية غير صالحة. اكتب رقمًا موجبًا مثل 30000." : "Invalid budget. Enter a positive number such as 30000."}
        </div>
      ) : shown.length === 0 ? (
        <div className="panel-ivory">
          <p className="text-sm text-secondary mb-3">
            {isAr
              ? `لا توجد قطعة عيار ${karat} متاحة الآن داخل هذه الميزانية. لن نوسع الشروط تلقائيًا؛ اختر تغيير شرط واحد:`
              : `No available ${karat}K piece fits this budget right now. We will not widen conditions automatically; change one:`}
          </p>
          <div className="flex gap-2 flex-wrap">
            {nearestAbove && budgetMinor !== null ? (
              <>
                <p className="text-sm" role="status" style={{ width: "100%" }}>
                  {isAr
                    ? `أقرب قطعة عيار ${karat} متاحة فعلًا: «${nearestAbove.nameAr}» بسعر ${formatMoney(nearestAbove.priceMinor, locale)}، يعني فوق ميزانيتك بمقدار ${formatMoney(nearestAbove.priceMinor - budgetMinor, locale)}.`
                    : `Nearest actually available ${karat}K piece: “${nearestAbove.nameEn}” at ${formatMoney(nearestAbove.priceMinor, locale)}, which is ${formatMoney(nearestAbove.priceMinor - budgetMinor, locale)} above your budget.`}
                </p>
                <button type="button" className="btn btn-outline btn-sm" style={{ minHeight: 44 }}
                  onClick={() => setBudgetStr(String(Math.ceil(nearestAbove.priceMinor / 100)))}>
                  {isAr ? `زوّدي الميزانية لسعرها (${formatMoney(nearestAbove.priceMinor, locale)})` : `Raise budget to its price (${formatMoney(nearestAbove.priceMinor, locale)})`}
                </button>
                <Link href={`${base}/products/${nearestAbove.slug}?variantId=${encodeURIComponent(nearestAbove.defaultVariantId)}`} className="btn btn-dark btn-sm">
                  {isAr ? "شوف القطعة الأقرب" : "View nearest piece"}
                </Link>
              </>
            ) : (
              <p className="text-sm" role="status" style={{ width: "100%" }}>
                {isAr ? `مفيش قطعة عيار ${karat} متاحة حاليًا أصلًا عشان نقترح أقرب سعر.` : `No ${karat}K piece is currently available to suggest a nearest price from.`}
              </p>
            )}
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setBudgetStr("")}>
              {isAr ? "اعرض كل العيار بدون سقف" : "Show karat without a cap"}
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setKarat(karat === 21 ? 18 : 21)}>
              {isAr ? `جرّب عيار ${karat === 21 ? 18 : 21}` : `Try ${karat === 21 ? 18 : 21}K`}
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="text-xs text-muted mb-3" role="status">
            {isAr ? `${matches.length} قطعة مطابقة متاحة؛ نعرض أقرب 3 لسقفك.` : `${matches.length} matching pieces available; showing the 3 closest to your cap.`}
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 16 }}>
            {shown.map((item) => (
              <article key={item.id} className="panel-ivory flex-col gap-2">
                <span className="badge badge-gold" style={{ alignSelf: "flex-start" }}>
                  {item.karat}K • {formatGrams(item.billableMicroGrams, locale)}
                </span>
                <h3 style={{ fontSize: "1.05rem", margin: 0 }}>{isAr ? item.nameAr : item.nameEn}</h3>
                <div className="text-xs text-muted">{item.skuPrefix} • {isAr ? "متاحة بالسيوف" : "In stock, El-Seyouf"}</div>
                <bdi className="tabular font-bold text-lg">{formatMoney(item.priceMinor, locale, item.currency)}</bdi>
                <span className="text-xs text-muted">{isAr ? "شامل المصنعية، قبل التوصيل" : "Incl. workmanship, before delivery"}</span>
                <div className="flex gap-2 flex-wrap">
                  <Link href={`${base}/products/${item.slug}`} className="btn btn-dark btn-sm">{isAr ? "شوف القطعة" : "View piece"}</Link>
                  <button type="button" className="btn btn-outline btn-sm" aria-expanded={alertFor === item.id}
                    onClick={() => setAlertFor(alertFor === item.id ? null : item.id)}>
                    {isAr ? "بلغني لو دخلت ميزانيتي" : "Alert me in my budget"}
                  </button>
                </div>
                {alertFor === item.id && (
                  <PriceAlertForm
                    locale={locale}
                    target={{
                      type: "product",
                      label: isAr ? item.nameAr : item.nameEn,
                      variantLabel: item.skuPrefix,
                      currentMinor: item.priceMinor,
                      defaultThresholdMinor: budgetMinor ?? item.priceMinor,
                    }}
                  />
                )}
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
