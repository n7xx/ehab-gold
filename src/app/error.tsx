"use client";

import Link from "next/link";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="container section">
      <div className="empty-state" role="alert">
        <span className="eyebrow">EHAB GOLD</span>
        <h1 className="section-title">حصلت مشكلة مؤقتة</h1>
        <p>
          ما تقلقيش، الصفحة دي ما أكدتش أي دفع أو حجز. لو كنت في نص عملية، تحقق من حالتها برقم الطلب قبل ما تحاول تاني، عشان ما تتكررش.
        </p>
        <p className="text-sm text-muted" lang="en" dir="ltr">
          Something went wrong temporarily. This page confirmed no payment or booking; if you were mid-checkout, check the order status before retrying so nothing is duplicated.
        </p>
        <div className="flex gap-3 flex-wrap" style={{ justifyContent: "center", marginTop: 20 }}>
          <button type="button" className="btn btn-dark btn-lg" onClick={reset}>
            حاولي تاني
          </button>
          <Link href="/eg/ar/track" className="btn btn-outline btn-lg">
            تتبع طلب
          </Link>
          <Link href="/eg/ar/shop" className="btn btn-outline btn-lg">
            تصفحي المتجر
          </Link>
        </div>
      </div>
    </div>
  );
}
