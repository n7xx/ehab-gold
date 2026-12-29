"use client";

import React, { useState } from "react";

export default function EngravingPage() {
  const [text, setText] = useState("إيهاب ♥ مريم 2026");
  const [fontStyle, setFontStyle] = useState<"serif" | "script">("serif");

  return (
    <div className="container section-tight" style={{ maxWidth: 820 }}>
      <span className="eyebrow">النقش بالليزر</span>
      <h1 className="section-title mb-2">معاينة النقش على الدبلة قبل الاعتماد</h1>
      <p className="text-sm text-secondary mb-6">
        حد المساحة العملية للدبلة حتى 20 حرفًا. القطع المنقوشة حسب الطلب تخضع لشروط الاستبدال المعتمدة قبل التنفيذ.
      </p>
      <div className="panel flex-col gap-4">
        <div
          style={{
            background: "linear-gradient(135deg, #F3D999 0%, #D9AC57 50%, #F7E5B4 100%)",
            height: 110,
            borderRadius: 999,
            border: "4px solid #A87B2D",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "inset 0 8px 20px rgba(0,0,0,0.22)",
          }}
        >
          <span
            style={{
              fontFamily: fontStyle === "serif" ? "var(--font-display-ar)" : "Georgia, italic, serif",
              fontSize: "1.6rem",
              fontWeight: 600,
              color: "#5C3D0E",
              textShadow: "0 1px 0 rgba(255,255,255,0.5)",
            }}
          >
            {text || "معاينة النص"}
          </span>
        </div>
        <div className="field">
          <label className="field-label">النص المطلوب ({text.length}/20)</label>
          <input className="input" maxLength={20} value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <div className="flex gap-2">
          <button type="button" className={`btn btn-sm ${fontStyle === "serif" ? "btn-dark" : "btn-outline"}`} onClick={() => setFontStyle("serif")}>خط كلاسيك</button>
          <button type="button" className={`btn btn-sm ${fontStyle === "script" ? "btn-dark" : "btn-outline"}`} onClick={() => setFontStyle("script")}>خط انسيابي</button>
        </div>
      </div>
    </div>
  );
}
