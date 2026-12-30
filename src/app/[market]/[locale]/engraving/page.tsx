"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { graphemeCount } from "@/lib/ux-forms";

/**
 * UX-056: one documented grapheme limit per engraving surface, counted as
 * user-perceived characters (combining marks / emoji = 1), independent
 * fields for a pair, mixed-direction preview, and text kept across
 * back/refresh on this device. Price/duration/policy are confirmed with
 * the branch before production, never invented here.
 */
const LIMITS: Record<string, Record<string, number>> = {
  band: { "3": 12, "4": 16, "6": 20 },
  pair: { "3": 12, "4": 16, "6": 20 },
  ring: { "3": 10, "4": 14, "6": 18 },
  pendant: { "3": 14, "4": 20, "6": 24 },
  bracelet: { "3": 16, "4": 22, "6": 28 },
};

export default function EngravingPage() {
  const pathname = usePathname() ?? "/eg/ar/engraving";
  const parts = pathname.split("/");
  const base = parts.slice(0, 3).join("/") || "/eg/ar";
  const isAr = parts[2] !== "en";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const [text, setText] = useState(isAr ? "إيهاب ♥ مريم 2026" : "Ehab ♥ Mariam 2026");
  const [text2, setText2] = useState("");
  const [fontStyle, setFontStyle] = useState<"serif" | "script">("serif");
  const [piece, setPiece] = useState("band");
  const [width, setWidth] = useState("4");
  const [cleared, setCleared] = useState<{ text: string; text2: string } | null>(null);

  const max = LIMITS[piece]?.[width] ?? 20;
  const count = graphemeCount(text);
  const count2 = graphemeCount(text2);
  const over = count > max;
  const over2 = piece === "pair" && count2 > max;
  const dir = useMemo(() => (/[\u0590-\u08FF]/.test(text) ? "rtl" : "ltr"), [text]);
  const dir2 = useMemo(() => (/[\u0590-\u08FF]/.test(text2) ? "rtl" : "ltr"), [text2]);

  // Restoring a device-local draft is syncing from an external store.
  /* eslint-disable react-hooks/set-state-in-effect -- device-local draft restore */
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem("eg-engraving-draft");
      if (saved) {
        const d = JSON.parse(saved);
        if (typeof d.text === "string") setText(d.text);
        if (typeof d.text2 === "string") setText2(d.text2);
        if (typeof d.piece === "string") setPiece(d.piece);
        if (typeof d.width === "string") setWidth(d.width);
      }
    } catch { /* draft is optional */ }
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */
  useEffect(() => {
    try { sessionStorage.setItem("eg-engraving-draft", JSON.stringify({ text, text2, piece, width })); } catch { /* ignore */ }
  }, [text, text2, piece, width]);

  const fitsNote =
    width === "3"
      ? t("سطح رفيع (3 مم): النص الطويل بيصغر جدًا، الأفضل أسماء قصيرة أو تاريخ.", "Narrow surface (3mm): long text becomes very small; short names or a date work best.")
      : width === "6"
        ? t("سطح عريض (6 مم): مساحة مريحة لنص أطول وخط أوضح.", "Wide surface (6mm): comfortable room for longer text and a clearer font.")
        : t("سطح متوسط (4 مم): مناسبة لأسماء وتاريخ قصير.", "Medium surface (4mm): suited to names and a short date.");

  const preview = (value: string, d: string, label: string) => (
    <div
      role="img"
      aria-label={`${label}: ${value || t("بدون نص", "no text")}`}
      style={{
        background: "linear-gradient(135deg, #F3D999 0%, #D9AC57 50%, #F7E5B4 100%)",
        height: width === "3" ? 64 : width === "6" ? 120 : 96,
        borderRadius: 999,
        border: "4px solid #A87B2D",
        display: "flex", alignItems: "center", justifyContent: "center",
        boxShadow: "inset 0 8px 20px rgba(0,0,0,0.22)",
        paddingInline: 24, overflow: "hidden",
      }}
    >
      <span dir={d} style={{
        fontFamily: fontStyle === "serif" ? "var(--font-display-ar)" : "Georgia, italic, serif",
        fontSize: width === "3" ? "1.05rem" : "1.5rem",
        fontWeight: 600, color: "#5C3D0E",
        textShadow: "0 1px 0 rgba(255,255,255,0.5)", whiteSpace: "nowrap",
      }}>
        {value || t("معاينة النص", "Text preview")}
      </span>
    </div>
  );

  const field = (
    id: string, label: string, value: string, set: (v: string) => void, c: number, isOver: boolean
  ) => (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label} <span className="tabular">({c}/{max})</span>
      </label>
      <input id={id} className="input" dir="auto" value={value} onChange={(e) => set(e.target.value)}
        aria-invalid={isOver} aria-describedby={`${id}-hint${isOver ? ` ${id}-err` : ""}`} />
      <span id={`${id}-hint`} className="text-xs text-muted">
        {t("العدّ بالحروف المركبة (التشكيل والرموز كحرف واحد). العربي من اليمين والإنجليزي من الشمال تلقائيًا، والنص المختلط بيظهر باتجاهه الطبيعي.",
           "Counted in graphemes (combining marks and symbols count as one). Arabic reads right-to-left and English left-to-right automatically, including mixed text.")}
      </span>
      {isOver && (
        <span id={`${id}-err`} className="field-error" role="alert">
          {t(`النص أطول من حد السطح ده (${max} حرف مركب). اختصر النص أو اختر سطحًا أعرض، ومش هنقصّه من نفسنا.`,
             `Text exceeds this surface limit (${max} graphemes). Shorten it or choose a wider surface; we will not truncate it silently.`)}
        </span>
      )}
    </div>
  );

  return (
    <div className="container section-tight" style={{ maxWidth: 820 }}>
      <span className="eyebrow">{t("النقش بالليزر", "Laser engraving")}</span>
      <h1 className="section-title mb-2">{t("معاينة النقش قبل الاعتماد", "Preview engraving before approval")}</h1>
      <p className="text-sm text-secondary mb-6">
        {t(
          "المعاينة تقريبية لشكل النص واتجاهه، والحجم الفعلي بيتحدد على مقاس وعرض قطعتك الحقيقية. السعر والمدة وسياسة استبدال القطع المنقوشة حسب الطلب بتتأكد معاك قبل التنفيذ، لا بعدُه. نصك محفوظ على الجهاز ده بس لحد ما ترجع.",
          "The preview is approximate for text shape and direction; actual size depends on your real piece. Price, duration, and exchange terms for engraved-to-order pieces are confirmed with you before production, not after. Your text is kept on this device only."
        )}
      </p>
      <div className="panel flex-col gap-4 premium-form">
        <div className="flex gap-3 flex-wrap">
          <div className="field">
            <label className="field-label" htmlFor="eng-piece">{t("نوع القطعة", "Piece type")}</label>
            <select id="eng-piece" className="select" value={piece} onChange={(e) => setPiece(e.target.value)}>
              <option value="band">{t("دبلة", "Band")}</option>
              <option value="pair">{t("زوج دبل (نقشان مستقلان)", "Pair of bands (two independent texts)")}</option>
              <option value="ring">{t("خاتم", "Ring")}</option>
              <option value="pendant">{t("دلاية", "Pendant")}</option>
              <option value="bracelet">{t("إسورة", "Bracelet")}</option>
            </select>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="eng-width">{t("عرض سطح النقش", "Engraving surface width")}</label>
            <select id="eng-width" className="select" value={width} onChange={(e) => setWidth(e.target.value)}>
              <option value="3">{t("رفيع 3 مم", "Narrow 3mm")}</option>
              <option value="4">{t("متوسط 4 مم", "Medium 4mm")}</option>
              <option value="6">{t("عريض 6 مم", "Wide 6mm")}</option>
            </select>
          </div>
        </div>
        <p className="text-xs text-muted" style={{ margin: 0 }}>
          {fitsNote} {t(`حد السطح ده ${max} حرف مركب لكل نقش.`, `This surface allows ${max} graphemes per engraving.`)}
        </p>

        {preview(text, dir, t("معاينة تقريبية للنقش الأول", "Approximate preview of first engraving"))}
        {piece === "pair" && preview(text2, dir2, t("معاينة تقريبية للنقش الثاني", "Approximate preview of second engraving"))}

        {field("eng-text", piece === "pair" ? t("نص الدبلة الأولى", "First band text") : t("النص المطلوب", "Engraving text"), text, setText, count, over)}
        {piece === "pair" && field("eng-text2", t("نص الدبلة الثانية", "Second band text"), text2, setText2, count2, over2)}

        <div className="flex gap-2 flex-wrap items-center" role="group" aria-label={t("خط النقش", "Engraving font")}>
          <button type="button" aria-pressed={fontStyle === "serif"} className={`btn btn-sm ${fontStyle === "serif" ? "btn-dark" : "btn-outline"}`} onClick={() => setFontStyle("serif")}>{t("خط كلاسيك", "Classic font")}</button>
          <button type="button" aria-pressed={fontStyle === "script"} className={`btn btn-sm ${fontStyle === "script" ? "btn-dark" : "btn-outline"}`} onClick={() => setFontStyle("script")}>{t("خط انسيابي", "Script font")}</button>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => { setCleared({ text, text2 }); setText(""); setText2(""); }}>
            {t("مسح النص", "Clear text")}
          </button>
          {cleared && (
            <span role="status" className="text-sm">
              {t("اتمسح النص.", "Text cleared.")}{" "}
              <button type="button" className="btn-link" onClick={() => { setText(cleared.text); setText2(cleared.text2); setCleared(null); }}>
                {t("تراجع", "Undo")}
              </button>
            </span>
          )}
        </div>

        <div className="panel-ivory text-sm text-secondary">
          {t(
            "قبل ما نبدأ: بنأكد معاك النص حرفيًا، والسعر، والمدة، وإن القطعة المنقوشة حسب الطلب لها شروط استبدال خاصة. المعاينة دي مش اعتماد نهائي.",
            "Before we start, we confirm the exact text, price, duration, and the special exchange terms for engraved-to-order pieces. This preview is not final approval."
          )}
          {(over || over2) && (
            <p className="field-error" role="alert">
              {t("قصّر النص اللي فوق الحد الأول، وبعدين اطلب النقش.", "Shorten the over-limit text first, then request engraving.")}
            </p>
          )}
          <div className="flex gap-2 flex-wrap mt-3">
            {over || over2 ? (
              <span className="btn btn-dark btn-sm" aria-disabled="true" style={{ opacity: 0.55 }}>
                {t("اطلب النقش من الفرع", "Request engraving")}
              </span>
            ) : (
              <Link href={`${base}/contact`} className="btn btn-dark btn-sm">{t("اطلب النقش من الفرع", "Request engraving")}</Link>
            )}
            <Link href={`${base}/size-guide`} className="btn btn-outline btn-sm">{t("تأكد من المقاس أولًا", "Check your size first")}</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
