import Link from "next/link";

export default function NotFound() {
  return (
    <div className="container section">
      <div className="empty-state">
        <span className="eyebrow">EHAB GOLD</span>
        <h1 className="section-title">الصفحة دي مش موجودة</h1>
        <p>يمكن الرابط اتغير أو القطعة اتباعت. ارجعي للمتجر وشوفي أحدث القطع المتاحة، أو تابعي طلبك وشهادتك من الروابط دي.</p>
        <p className="text-sm text-muted" lang="en" dir="ltr">
          This page does not exist. The link may have changed or the piece may have sold; browse the shop or track an order below.
        </p>
        <div className="flex gap-3 flex-wrap" style={{ justifyContent: "center", marginTop: 20 }}>
          <Link href="/eg/ar/shop" className="btn btn-dark btn-lg">تصفحي المتجر</Link>
          <Link href="/eg/ar/prices" className="btn btn-outline btn-lg">أسعار الذهب اليوم</Link>
          <Link href="/eg/ar/track" className="btn btn-outline btn-lg">تتبع طلب</Link>
          <Link href="/eg/ar/contact" className="btn btn-outline btn-lg">تواصل مع الفرع</Link>
        </div>
      </div>
    </div>
  );
}
