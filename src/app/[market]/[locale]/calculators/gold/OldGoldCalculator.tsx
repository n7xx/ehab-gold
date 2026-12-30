"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { parseDecimalInput } from "@/lib/arabic";
import { formatMoney, type Locale, type MarketCode } from "@/lib/format";

interface Row { id: number; karat: number; gross: string; nonGold: string; }

export interface RowResult {
  netGrams: number | null;
  valueMinor: number | null;
  error: string | null;
}

/** EG-072 row math: net = gross - non-gold; value = net x store buy rate for that karat (no second purity factor). */
export function calcRow(
  row: { karat: number; gross: string; nonGold: string },
  buyRatesMinor: Record<number, number>,
  isAr: boolean
): RowResult {
  const gross = parseDecimalInput(row.gross);
  const nonGold = row.nonGold.trim() === "" ? 0 : parseDecimalInput(row.nonGold);
  if (gross === null) return { netGrams: null, valueMinor: null, error: isAr ? "وزن إجمالي غير صالح (اكتب ٢٫٥ أو 2.5، بدون سالب)." : "Invalid gross weight (use 2.5, no negatives)." };
  if (nonGold === null) return { netGrams: null, valueMinor: null, error: isAr ? "وزن المكونات غير الذهبية غير صالح." : "Invalid non-gold weight." };
  if (gross <= 0) return { netGrams: null, valueMinor: null, error: isAr ? "الوزن الإجمالي لازم يكون أكبر من صفر." : "Gross weight must be above zero." };
  if (nonGold > gross) return { netGrams: null, valueMinor: null, error: isAr ? "وزن الفصوص أكبر من الوزن الإجمالي، راجع الأرقام." : "Non-gold weight exceeds gross weight." };
  const buy = buyRatesMinor[row.karat];
  if (!buy || buy <= 0) return { netGrams: gross - nonGold, valueMinor: null, error: isAr ? `سعر شراء المحل لعيار ${row.karat} غير متاح حاليًا.` : `Store buy rate for ${row.karat}K is unavailable.` };
  const net = gross - nonGold;
  return { netGrams: net, valueMinor: Math.round(net * buy), error: null };
}

export function OldGoldCalculator({
  buyRatesMinor,
  locale,
  marketCode,
  rateNote,
}: {
  buyRatesMinor: Record<number, number>;
  locale: Locale;
  marketCode: MarketCode;
  rateNote?: string;
}) {
  const isAr = locale === "ar";
  const base = `/${marketCode}/${locale}`;
  const [rows, setRows] = useState<Row[]>([
    { id: 1, karat: 21, gross: "5", nonGold: "" },
    { id: 2, karat: 18, gross: "3", nonGold: "0.5" },
  ]);
  const [nextId, setNextId] = useState(3);
  const [usePartialConfirmed, setUsePartialConfirmed] = useState(false);

  const results = useMemo(() => rows.map((r) => calcRow(r, buyRatesMinor, isAr)), [rows, buyRatesMinor, isAr]);
  const valid = results.filter((r) => r.valueMinor !== null);
  const totalMinor = valid.reduce((a, r) => a + (r.valueMinor ?? 0), 0);
  const partial = valid.length !== rows.length;

  // UX-053: carry an editable, clearly-indicative summary into the exchange
  // request form on this device only. It is never a balance or a discount.
  useEffect(() => {
    try {
      const line = (r: Row, i: number, ar: boolean) => {
        const res = results[i];
        const net = res.netGrams !== null ? res.netGrams.toFixed(2) : (ar ? "غير صالح" : "invalid");
        const val = res.valueMinor !== null ? formatMoney(res.valueMinor, ar ? "ar" : "en") : (ar ? "غير متاح" : "unavailable");
        return ar
          ? `قطعة ${i + 1}: عيار ${r.karat}، إجمالي ${r.gross || "-"} جم، فصوص/غير ذهب ${r.nonGold || "0"} جم، صافي ${net} جم، قيمة تقديرية ${val}`
          : `Piece ${i + 1}: ${r.karat}K, gross ${r.gross || "-"}g, stones/non-gold ${r.nonGold || "0"}g, net ${net}g, estimated ${val}`;
      };
      const total = (ar: boolean) => valid.length ? formatMoney(totalMinor, ar ? "ar" : "en") : (ar ? "غير متاح" : "unavailable");
      sessionStorage.setItem("eg-exchange-carry", JSON.stringify({
        summaryAr: [...rows.map((r, i) => line(r, i, true)), `${partial ? "إجمالي جزئي (صفوف صالحة فقط)" : "الإجمالي التقديري"}: ${total(true)} (استرشادي، ليس رصيدًا)`].join("\n"),
        summaryEn: [...rows.map((r, i) => line(r, i, false)), `${partial ? "Partial total (valid rows only)" : "Estimated total"}: ${total(false)} (indicative, not credit)`].join("\n"),
        partial,
        savedAt: new Date().toISOString(),
      }));
    } catch { /* private mode: carry is optional */ }
  }, [rows, results, valid.length, totalMinor, partial]);

  const update = (id: number, patch: Partial<Row>) =>
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const move = (idx: number, dir: -1 | 1) =>
    setRows((prev) => {
      const next = [...prev];
      const j = idx + dir;
      if (j < 0 || j >= next.length) return prev;
      [next[idx], next[j]] = [next[j], next[idx]];
      return next;
    });

  return (
    <section className="panel mb-6" aria-label={isAr ? "حاسبة دهبي يساوي كام" : "What is my gold worth"}>
      <h2 style={{ fontSize: "1.3rem", marginBottom: 4 }}>{isAr ? "دهبي يساوي كام؟" : "What is my gold worth?"}</h2>
      <p className="text-sm text-secondary mb-4">
        {isAr
          ? "تقدير استرشادي بسعر شراء المحل من العميل لكل عيار، على الوزن الصافي بعد خصم الفصوص والمكونات غير الذهبية. القيمة النهائية بعد الفحص والوزن الفعلي في الفرع، والتقدير ليس رصيدًا ولا عربونًا ولا خصمًا من فاتورة."
          : "Indicative estimate at the store buy-from-customer rate per karat, on net weight after stones/non-gold parts. Final value follows in-branch inspection and weighing; this is not credit, a deposit, or an invoice discount."}
        {rateNote ? ` ${rateNote}` : ""}
      </p>

      <div className="flex-col gap-4">
        {rows.map((row, idx) => {
          const res = results[idx];
          return (
            <fieldset key={row.id} className="panel-ivory" style={{ border: "none", margin: 0 }}>
              <legend className="font-semibold text-sm">{isAr ? `قطعة ${idx + 1}` : `Piece ${idx + 1}`}</legend>
              <div className="flex gap-3 flex-wrap items-end mt-2">
                <div className="field">
                  <label className="field-label" htmlFor={`og-karat-${row.id}`}>{isAr ? "العيار" : "Karat"}</label>
                  <select id={`og-karat-${row.id}`} className="select" value={row.karat} onChange={(e) => update(row.id, { karat: Number(e.target.value) })}>
                    <option value={24}>24K</option><option value={21}>21K</option><option value={18}>18K</option><option value={14}>14K</option>
                  </select>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor={`og-gross-${row.id}`}>{isAr ? "الوزن الإجمالي (جم)" : "Gross weight (g)"}</label>
                  <input id={`og-gross-${row.id}`} className="input tabular" inputMode="decimal" value={row.gross}
                    onChange={(e) => update(row.id, { gross: e.target.value })} aria-invalid={Boolean(res.error)} />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor={`og-nongold-${row.id}`}>{isAr ? "فصوص/غير ذهب (جم، اختياري)" : "Stones/non-gold (g, optional)"}</label>
                  <input id={`og-nongold-${row.id}`} className="input tabular" inputMode="decimal" value={row.nonGold}
                    onChange={(e) => update(row.id, { nonGold: e.target.value })} />
                </div>
                <div className="text-sm">
                  <div className="text-xs text-muted">{isAr ? "الوزن الصافي" : "Net weight"}</div>
                  <bdi className="tabular font-semibold">{res.netGrams !== null ? `${res.netGrams.toFixed(2)} ${isAr ? "جم" : "g"}` : "—"}</bdi>
                </div>
                <div className="text-sm">
                  <div className="text-xs text-muted">{isAr ? `سعر شراء المحل عيار ${row.karat}` : `Store buy rate ${row.karat}K`}</div>
                  <bdi className="tabular">{buyRatesMinor[row.karat] ? formatMoney(buyRatesMinor[row.karat], locale) : isAr ? "غير متاح" : "Unavailable"}</bdi>
                </div>
                <div className="text-sm">
                  <div className="text-xs text-muted">{isAr ? "قيمة تقديرية" : "Estimated value"}</div>
                  <bdi className="tabular font-bold text-gold">{res.valueMinor !== null ? formatMoney(res.valueMinor, locale) : "—"}</bdi>
                </div>
                <div className="flex gap-1">
                  <button type="button" className="btn btn-outline btn-sm" disabled={idx === 0} onClick={() => move(idx, -1)} aria-label={isAr ? "نقل لأعلى" : "Move up"}>↑</button>
                  <button type="button" className="btn btn-outline btn-sm" disabled={idx === rows.length - 1} onClick={() => move(idx, 1)} aria-label={isAr ? "نقل لأسفل" : "Move down"}>↓</button>
                  <button type="button" className="btn btn-outline btn-sm" disabled={rows.length === 1}
                    onClick={() => setRows((prev) => prev.filter((r) => r.id !== row.id))}>
                    {isAr ? "حذف" : "Remove"}
                  </button>
                </div>
              </div>
              {res.error && <div className="callout callout-error text-xs mt-2" role="alert">{res.error}</div>}
            </fieldset>
          );
        })}
      </div>

      <button type="button" className="btn btn-outline btn-sm mt-4"
        onClick={() => { setRows((prev) => [...prev, { id: nextId, karat: 21, gross: "", nonGold: "" }]); setNextId(nextId + 1); }}>
        {isAr ? "+ أضف قطعة أخرى" : "+ Add another piece"}
      </button>

      <div className="panel-ivory mt-4" role="status" aria-live="polite">
        <div className="flex justify-between font-bold text-lg flex-wrap gap-2">
          <span>{partial ? (isAr ? "إجمالي جزئي (صفوف صالحة فقط)" : "Partial total (valid rows only)") : isAr ? "الإجمالي التقديري" : "Estimated total"}</span>
          <bdi className="tabular text-gold">{valid.length ? formatMoney(totalMinor, locale) : isAr ? "غير متاح" : "Unavailable"}</bdi>
        </div>
        {partial && (
          <>
            <p className="text-xs text-secondary mt-1" role="alert">
              {isAr
                ? `فيه ${rows.length - valid.length} قطعة محتاجة مراجعة، فالإجمالي ده للصفوف الصالحة بس ومش قيمة نهائية ولا رصيد.`
                : `${rows.length - valid.length} item(s) need review, so this total covers valid rows only; it is not a final value or credit.`}
            </p>
            <label className="flex gap-2 items-center mt-2 text-sm">
              <input type="checkbox" checked={usePartialConfirmed} onChange={(e) => setUsePartialConfirmed(e.target.checked)} />
              <span>{isAr ? "فاهمة إنها قيمة جزئية، واستخدمي الصفوف الصالحة بس للتصفح" : "I understand this is partial; use valid rows only for browsing"}</span>
            </label>
          </>
        )}
        <div className="flex gap-2 flex-wrap mt-3">
          <Link href={`${base}/book?service=exchange_valuation`} className="btn btn-dark btn-sm">
            {isAr ? "احجز تقييم في السيوف" : "Book a valuation at El-Seyouf"}
          </Link>
          {valid.length > 0 && totalMinor > 0 && (!partial || usePartialConfirmed) && (
            <Link href={`${base}/shop?maxPrice=${Math.floor(totalMinor / 100)}`} className="btn btn-outline btn-sm">
              {partial
                ? isAr ? "شوف قطع في حدود القيمة الجزئية دي" : "See pieces within this partial value"
                : isAr ? "شوف قطع في حدود القيمة دي" : "See pieces within this value"}
            </Link>
          )}
          {partial && valid.length > 0 && !usePartialConfirmed && (
            <span className="text-xs text-muted" role="status">
              {isAr ? "رابط التصفح بالميزانية متوقف لحد ما تأكدي استخدام القيمة الجزئية أو تصلحي الصفوف." : "Budget browsing is paused until you confirm the partial value or fix the rows."}
            </span>
          )}
          <Link href={`${base}/exchange`} className="btn btn-outline btn-sm">
            {isAr ? "إزاي بيتم الاستبدال؟" : "How exchange works"}
          </Link>
        </div>
      </div>
    </section>
  );
}
