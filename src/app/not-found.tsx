import Link from "next/link";

export default function NotFound() {
  return (
    <div className="container section">
      <div className="empty-state">
        <span className="eyebrow">EHAB GOLD</span>
        <h1 className="section-title">الصفحة دي مش موجودة</h1>
        <p>يمكن الرابط اتغير أو القطعة اتباعت. ارجعي للمتجر وشوفي أحدث القطع المتاحة بسعر السوق الحي.</p>
        <div className="flex gap-3 flex-wrap" style={{ justifyContent: "center", marginTop: 20 }}>
          <Link href="/eg/ar/shop" className="btn btn-dark btn-lg">تصفحي المتجر</Link>
          <Link href="/eg/ar/prices" className="btn btn-outline btn-lg">أسعار الذهب اليوم</Link>
        </div>
      </div>
    </div>
  );
}
