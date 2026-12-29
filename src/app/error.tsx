"use client";

import Link from "next/link";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="container section">
      <div className="empty-state" role="alert">
        <span className="eyebrow">EHAB GOLD</span>
        <h1 className="section-title">حصلت مشكلة مؤقتة</h1>
        <p>ما تقلقيش، ما اتخصمش أي مبلغ. جربي تاني أو ارجعي للمتجر.</p>
        <div className="flex gap-3 flex-wrap" style={{ justifyContent: "center", marginTop: 20 }}>
          <button type="button" className="btn btn-dark btn-lg" onClick={reset}>
            حاولي تاني
          </button>
          <Link href="/eg/ar/shop" className="btn btn-outline btn-lg">
            تصفحي المتجر
          </Link>
        </div>
      </div>
    </div>
  );
}
