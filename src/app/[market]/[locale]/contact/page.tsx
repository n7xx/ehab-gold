import Link from "next/link";
import { ServiceRequestForm } from "@/components/ServiceRequestClient";
import { getLocale, getMarket } from "@/lib/format";

export default async function ContactPage({ params }: { params: Promise<{ market: string; locale: string }> }) {
  const { market, locale } = await params;
  const base = `/${getMarket(market).code}/${getLocale(locale)}`;
  return (
    <div className="container section-tight" style={{ maxWidth: 780 }}>
      <span className="eyebrow">الدعم والتواصل</span>
      <h1 className="section-title mb-2">تواصل مع فرع السيوف</h1>
      <p className="text-sm text-secondary mb-6">
        اختر القناة المناسبة. مواعيد الفرع المعلنة: يوميًا 11 صباحًا حتى 10 مساءً بتوقيت القاهرة.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }} className="mb-6">
        <div className="panel">
          <h2 style={{ fontSize: "1.05rem" }}>واتساب الفرع</h2>
          <p className="text-sm text-secondary"><bdi dir="ltr" className="font-bold">+20 127 477 7793</bdi></p>
          <a href="https://wa.me/201274777793" target="_blank" rel="noopener noreferrer" className="btn btn-dark btn-sm">
            افتح واتساب
          </a>
          <p className="text-xs text-muted mt-2">الرابط بيفتح محادثة عندك، لا يُرسل شيء تلقائيًا من الموقع.</p>
        </div>
        <div className="panel">
          <h2 style={{ fontSize: "1.05rem" }}>زيارة الفرع</h2>
          <p className="text-sm text-secondary">فرع السيوف، يوميًا 11 ص – 10 م بتوقيت القاهرة.</p>
          <Link href={`${base}/book`} className="btn btn-outline btn-sm">احجز زيارة</Link>
        </div>
        <div className="panel">
          <h2 style={{ fontSize: "1.05rem" }}>متابعة طلب أو شهادة</h2>
          <p className="text-sm text-secondary">برقم الطلب والهاتف، أو برمز الشهادة المطبوع على بطاقة القطعة.</p>
          <div className="flex gap-2 flex-wrap">
            <Link href={`${base}/track`} className="btn btn-outline btn-sm">تتبع طلب</Link>
            <Link href={`${base}/certificates/verify`} className="btn btn-outline btn-sm">تحقق من شهادة</Link>
          </div>
        </div>
      </div>
      <ServiceRequestForm
        requestType="contact"
        title="أرسل رسالة لفريق الخدمة"
        desc="تحصل على رقم متابعة بعد الحفظ الناجح لتسهيل الرد عليك."
        extraFields={[
          { key: "topic", label: "موضوع الرسالة", placeholder: "استفسار عن قطعة / موعد / طلب", required: true },
          { key: "message", label: "تفاصيل الرسالة", hint: "اكتب رقم الطلب أو رمز القطعة إن وجد، من غير بيانات دفع.", required: true },
        ]}
      />
    </div>
  );
}
