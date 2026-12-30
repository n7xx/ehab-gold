"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

function graphemes(text: string): string[] {
  try {
    const seg = new Intl.Segmenter("ar", { granularity: "grapheme" });
    return Array.from(seg.segment(text), (s) => s.segment);
  } catch {
    return Array.from(text);
  }
}

const MAX = 20;

export default function EngravingPage() {
  const pathname = usePathname() ?? "/eg/ar/engraving";
  const base = pathname.split("/").slice(0, 3).join("/") || "/eg/ar";
  const [text, setText] = useState("إيهاب ♥ مريم 2026");
  const [fontStyle, setFontStyle] = useState<"serif" | "script">("serif");
  const [piece, setPiece] = useState("band");
  const [width, setWidth] = useState("4");

  const chars = graphemes(text);
  const over = chars.length > MAX;
  const dir = useMemo(() => (/[\u0590-\u08FF]/.test(text) ? "rtl" : "ltr"), [text]);
  const fitsNote =
    width === "3"
      ? "دبلة رفيعة (3 مم): النص الطويل بيصغر جدًا، الأفضل أسماء قصيرة أو تاريخ."
      : width === "6"
        ? "دبلة عريضة (6 مم): مساحة مريحة لنص أطول وخط أوضح."
        : "دبلة متوسطة (4 مم): مناسبة لأسماء وتاريخ قصير.";

  return (
    <div className="container section-tight" style={{ maxWidth: 820 }}>
      <span className="eyebrow">النقش بالليزر</span>
      <h1 className="section-title mb-2">معاينة النقش على الدبلة قبل الاعتماد</h1>
      <p className="text-sm text-secondary mb-6">
        المعاينة تقريبية لشكل النص واتجاهه، والحجم الفعلي بيتحدد على مقاس وعرض قطعتك الحقيقية.
        السعر والمدة وسياسة استبدال القطع المنقوشة حسب الطلب بتتأكد معاك قبل التنفيذ، لا بعدُه.
      </p>
      <div className="panel flex-col gap-4">
        <div className="flex gap-3 flex-wrap">
          <div className="field">
            <label className="field-label" htmlFor="eng-piece">نوع القطعة</label>
            <select id="eng-piece" className="select" value={piece} onChange={(e) => setPiece(e.target.value)}>
              <option value="band">دبلة</option>
              <option value="ring">خاتم</option>
              <option value="pendant">دلاية</option>
              <option value="bracelet">إسورة</option>
            </select>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="eng-width">عرض سطح النقش</label>
            <select id="eng-width" className="select" value={width} onChange={(e) => setWidth(e.target.value)}>
              <option value="3">رفيع 3 مم</option>
              <option value="4">متوسط 4 مم</option>
              <option value="6">عريض 6 مم</option>
            </select>
          </div>
        </div>
        <p className="text-xs text-muted" style={{ margin: 0 }}>{fitsNote}</p>

        <div
          role="img"
          aria-label={`معاينة تقريبية للنقش: ${text || "بدون نص"}`}
          style={{
            background: "linear-gradient(135deg, #F3D999 0%, #D9AC57 50%, #F7E5B4 100%)",
            height: width === "3" ? 72 : width === "6" ? 140 : 110,
            borderRadius: 999,
            border: "4px solid #A87B2D",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "inset 0 8px 20px rgba(0,0,0,0.22)",
            paddingInline: 24,
            overflow: "hidden",
          }}
        >
          <span
            dir={dir}
            style={{
              fontFamily: fontStyle === "serif" ? "var(--font-display-ar)" : "Georgia, italic, serif",
              fontSize: width === "3" ? "1.1rem" : "1.6rem",
              fontWeight: 600,
              color: "#5C3D0E",
              textShadow: "0 1px 0 rgba(255,255,255,0.5)",
              whiteSpace: "nowrap",
            }}
          >
            {text || "معاينة النص"}
          </span>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="eng-text">
            النص المطلوب ({chars.length}/{MAX} حرف)
          </label>
          <input
            id="eng-text"
            className="input"
            dir="auto"
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-invalid={over}
            aria-describedby="eng-hint"
          />
          <span id="eng-hint" className="text-xs text-muted">
            العدّ بالحروف المركبة (التشكيل والرموز كحرف واحد). العربي بيظهر من اليمين والإنجليزي من الشمال تلقائيًا.
          </span>
          {over && (
            <div className="callout callout-error text-xs mt-2" role="alert">
              النص أطول من مساحة النقش العملية ({MAX} حرف). اختصر النص أو اختر سطح نقش أعرض.
            </div>
          )}
        </div>

        <div className="flex gap-2" role="group" aria-label="خط النقش">
          <button type="button" aria-pressed={fontStyle === "serif"} className={`btn btn-sm ${fontStyle === "serif" ? "btn-dark" : "btn-outline"}`} onClick={() => setFontStyle("serif")}>خط كلاسيك</button>
          <button type="button" aria-pressed={fontStyle === "script"} className={`btn btn-sm ${fontStyle === "script" ? "btn-dark" : "btn-outline"}`} onClick={() => setFontStyle("script")}>خط انسيابي</button>
        </div>

        <div className="panel-ivory text-sm text-secondary">
          قبل ما نبدأ: بنأكد معاك النص حرفيًا، والسعر، والمدة، وإن القطعة المنقوشة حسب الطلب لها شروط استبدال خاصة.
          <div className="flex gap-2 flex-wrap mt-3">
            <Link href={`${base}/contact`} className="btn btn-dark btn-sm">اطلب النقش من الفرع</Link>
            <Link href={`${base}/size-guide`} className="btn btn-outline btn-sm">تأكد من المقاس أولًا</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
