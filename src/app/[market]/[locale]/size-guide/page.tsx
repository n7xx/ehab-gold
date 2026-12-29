"use client";

import React from "react";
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
  return (
    <div className="container section-tight" style={{ maxWidth: 900 }}>
      <div className="section-header">
        <div>
          <span className="eyebrow">دليل المقاسات الدقيق</span>
          <h1 className="section-title">قياس الخاتم والدبلة والغويشة والسلسلة</h1>
          <p className="text-sm text-secondary mt-2">
            لا تعتمد على أبعاد الشاشة كمسطرة بلا معايرة. اطبع هذه الصفحة بنسبة 100% للتحقق من شريط المعايرة أدناه أو احجز قياسًا في فرع السيوف.
          </p>
        </div>
        <button type="button" className="btn btn-dark btn-sm no-print" onClick={() => window.print()}>
          <Printer size={15} /> طباعة 100%
        </button>
      </div>

      {/* Print calibration bar */}
      <div className="panel-ivory mb-6">
        <div className="text-xs font-semibold mb-2">علامة معايرة الطباعة (يجب أن يطابق طول الشريط 50 مم على مسطرة حقيقية بعد الطباعة بنسبة 100%):</div>
        <div style={{ width: "50mm", height: 14, background: "var(--charcoal)", borderInline: "2px solid var(--champagne)" }} />
      </div>

      <div className="data-table-wrap mb-6">
        <table className="data-table">
          <thead>
            <tr>
              <th>مقاس السوق المصري</th>
              <th>القطر الداخلي (مم)</th>
              <th>المحيط الداخلي (مم)</th>
            </tr>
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

      <div className="panel">
        <h2 style={{ fontSize: "1.2rem" }}>أطوال السلاسل ومقاسات الغوايش</h2>
        <ul className="text-sm text-secondary" style={{ lineHeight: 1.9 }}>
          <li><strong>40–42 سم:</strong> كوليه قريب من الرقبة (Choker).</li>
          <li><strong>45 سم:</strong> الطول الكلاسيكي الأكثر شيوعًا للدلايات.</li>
          <li><strong>50–55 سم:</strong> سلسلة متدرجة فوق الياقة.</li>
          <li><strong>الغوايش المغلقة:</strong> يُقاس القطر الداخلي بأوسع جزء من مفصل اليد (عادة 58 مم / 60 مم / 62 مم).</li>
        </ul>
      </div>
    </div>
  );
}
