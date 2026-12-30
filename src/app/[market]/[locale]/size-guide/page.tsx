"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { safeProductReturnTo } from "@/lib/ux-integrity";
import { Printer } from "lucide-react";

const RING_SIZES = [
  { eg: 14, innerMm: "14.8", circMm: "46.5" },
  { eg: 15, innerMm: "15.3", circMm: "48.0" },
  { eg: 16, innerMm: "15.9", circMm: "50.0" },
  { eg: 17, innerMm: "16.5", circMm: "51.9" },
  { eg: 18, innerMm: "17.2", circMm: "54.0" },
  { eg: 19, innerMm: "17.8", circMm: "56.0" },
  { eg: 20, innerMm: "18.5", circMm: "58.1" },
  { eg: 21, innerMm: "19.1", circMm: "60.0" },
  { eg: 22, innerMm: "19.8", circMm: "62.2" },
];

export default function SizeGuidePage() {
  const pathname = usePathname() ?? "/eg/ar/size-guide";
  const sp = useSearchParams();
  const base = pathname.split("/").slice(0, 3).join("/") || "/eg/ar";
  const isAr = !pathname.includes("/en/");
  // UX-079/020: return to the exact variant + customization the customer
  // left, validated as a same-site product path (no open redirect, no
  // silent reset to a default size).
  const returnTo = safeProductReturnTo(sp.get("returnTo"), base);
  const [piece, setPiece] = useState<"ring" | "bangle" | "chain">("ring");
  const [checks, setChecks] = useState<Record<string, boolean>>({});

  const checklist = [
    "طبعت بنسبة 100% بدون Fit to page",
    "قست شريط المعايرة بمسطرة حقيقية ولقيته 50 مم بالضبط",
    "قست في وقت معتدل (الإصبع بيورم مع الحر والمجهود)",
    "لو بين مقاسين، اخترت الأكبر أو حجزت قياس في الفرع",
  ];

  const returnBanner = returnTo ? (
    <div className="callout callout-success mb-6 no-print" role="status">
      <span>
        {isAr
          ? "جيت من قطعة محددة. ارجع لها بنفس المقاس واللون والتخصيص اللي اخترته، من غير ما يتصفّر اختيارك."
          : "You came from a specific piece. Return to it with the same size, color and customization you chose — nothing is reset."}
      </span>
      <Link href={returnTo} className="btn btn-dark btn-sm" style={{ minHeight: 44 }}>
        {isAr ? "ارجع لنفس القطعة والمقاس" : "Back to the same piece and size"}
      </Link>
    </div>
  ) : null;

  return (
    <div className="container section-tight" style={{ maxWidth: 900 }}>
      {returnBanner}
      <div className="section-header">
        <div>
          <span className="eyebrow">دليل المقاسات</span>
          <h1 className="section-title">قياس الخاتم والدبلة والغويشة والسلسلة</h1>
          <p className="text-sm text-secondary mt-2">
            لا تعتمد على أبعاد الشاشة كمسطرة بلا معايرة. اطبع الصفحة بنسبة 100% وتأكد من شريط المعايرة بمسطرة حقيقية،
            أو احجز قياسًا في فرع السيوف. الجدول استرشادي ويُعتمد نهائيًا بمقاسات المعرض عند التجربة.
          </p>
        </div>
        <button type="button" className="btn btn-dark btn-sm no-print" onClick={() => window.print()}>
          <Printer size={15} /> طباعة 100%
        </button>
      </div>

      <div className="flex gap-2 flex-wrap mb-6 no-print" role="group" aria-label="نوع القطعة">
        {([["ring", "خاتم / دبلة"], ["bangle", "غويشة"], ["chain", "سلسلة"]] as const).map(([k, label]) => (
          <button key={k} type="button" aria-pressed={piece === k}
            className={`tab-pill ${piece === k ? "active" : ""}`} onClick={() => setPiece(k)}>
            {label}
          </button>
        ))}
      </div>

      <div className="panel-ivory mb-6">
        <div className="text-xs font-semibold mb-2">
          علامة معايرة الطباعة: بعد الطباعة بنسبة 100% لازم طول الشريط يطابق 50 مم على مسطرة حقيقية. لو اختلف، لا تستخدم المطبوع للقياس.
        </div>
        <div style={{ width: "50mm", height: 14, background: "var(--charcoal)", borderInline: "2px solid var(--champagne)" }} aria-label="شريط معايرة 50 مم" />
        <div className="text-xs text-muted mt-1">0 ——— 25 مم ——— 50 مم</div>
      </div>

      {piece === "ring" && (
        <>
          <div className="panel mb-6">
            <h2 style={{ fontSize: "1.15rem" }}>إزاي تقيس؟</h2>
            <div className="flex gap-4 flex-wrap items-center">
              <svg width="140" height="140" viewBox="0 0 140 140" role="img" aria-label="رسم توضيحي: خاتم يوضع فوق دائرة المقاس المطابقة لقطرِه الداخلي">
                <circle cx="70" cy="70" r="52" fill="none" stroke="#79531D" strokeWidth="10" />
                <circle cx="70" cy="70" r="44" fill="none" stroke="#17634C" strokeWidth="2" strokeDasharray="5 4" />
                <line x1="26" y1="70" x2="114" y2="70" stroke="#17634C" strokeWidth="1.5" />
                <text x="70" y="64" textAnchor="middle" fontSize="11" fill="#17634C">القطر الداخلي</text>
              </svg>
              <ol className="text-sm text-secondary" style={{ lineHeight: 2, margin: 0, flex: 1, minWidth: 240 }}>
                <li>١. بخاتم موجود مناسب: ضعه فوق دوائر المقاسات المطبوعة وطابق حافته الداخلية مع الدائرة.</li>
                <li>٢. بدون خاتم: لف خيطًا أو شريط ورق حول قاعدة الإصبع، علّم نقطة الالتقاء، وقس الطول بالمليمتر = المحيط الداخلي.</li>
                <li>٣. قارن المحيط أو القطر بالجدول تحت واختر أقرب مقاس مصري.</li>
              </ol>
            </div>
          </div>
          <div className="data-table-wrap mb-6">
            <table className="data-table">
              <caption className="text-xs text-muted" style={{ textAlign: "start", padding: 8 }}>جدول مقاسات الخواتم والدبل الاسترشادي</caption>
              <thead>
                <tr><th>مقاس السوق المصري</th><th>القطر الداخلي (مم)</th><th>المحيط الداخلي (مم)</th></tr>
              </thead>
              <tbody>
                {RING_SIZES.map((r) => (
                  <tr key={r.eg}>
                    <td className="font-bold tabular">{r.eg}</td>
                    <td className="tabular">{r.innerMm} مم</td>
                    <td className="tabular">{r.circMm} مم</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {piece === "bangle" && (
        <div className="panel mb-6">
          <h2 style={{ fontSize: "1.15rem" }}>مقاس الغويشة المغلقة</h2>
          <ol className="text-sm text-secondary" style={{ lineHeight: 2, margin: 0 }}>
            <li>١. ضم صوابعك كأنك بتلبس الغويشة، ولف شريط قياس حول أوسع جزء من مفصل اليد.</li>
            <li>٢. المقاسات الشائعة للقطر الداخلي: 58 / 60 / 62 مم. لو بين مقاسين اختر الأكبر.</li>
            <li>٣. الغويشة المفصلية أو المفتوحة أقل حساسية للمقاس من المغلقة.</li>
          </ol>
        </div>
      )}

      {piece === "chain" && (
        <div className="panel mb-6">
          <h2 style={{ fontSize: "1.15rem" }}>أطوال السلاسل</h2>
          <ul className="text-sm text-secondary" style={{ lineHeight: 1.9, margin: 0 }}>
            <li><strong>40–42 سم:</strong> كوليه قريب من الرقبة (Choker).</li>
            <li><strong>45 سم:</strong> الطول الكلاسيكي الأكثر شيوعًا للدلايات.</li>
            <li><strong>50–55 سم:</strong> سلسلة متدرجة فوق الياقة.</li>
          </ul>
          <p className="text-xs text-muted mt-2">قس بسلسلة عندك أو بخيط حول الرقبة لنقطة الوقوف اللي تفضلها، وقارن بالسنتيمتر.</p>
        </div>
      )}

      <div className="panel mb-6 no-print">
        <h2 style={{ fontSize: "1.1rem" }}>قائمة تحقق قبل اعتماد المقاس</h2>
        <div className="flex-col gap-2 mt-2">
          {checklist.map((c) => (
            <label key={c} className="flex items-start gap-2 text-sm text-secondary">
              <input type="checkbox" checked={Boolean(checks[c])}
                onChange={(e) => setChecks((p) => ({ ...p, [c]: e.target.checked }))} />
              <span>{c}</span>
            </label>
          ))}
        </div>
        <p className="text-xs text-muted mt-3">
          {Object.values(checks).filter(Boolean).length === checklist.length
            ? "تمام، مقاسك جاهز للاعتماد المبدئي، والتأكيد النهائي عند التجربة أو التسليم."
            : "لو أي بند مش متحقق، القياس في الفرع أدق من التخمين."}
        </p>
        <Link href={`${base}/book?service=size_measurement`} className="btn btn-dark btn-sm mt-2">
          احجز قياس في السيوف
        </Link>
      </div>
      {returnBanner}
    </div>
  );
}
