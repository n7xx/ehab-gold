import Link from "next/link";
import { ServiceRequestForm } from "@/components/ServiceRequestClient";
import { getLocale, getMarket } from "@/lib/format";

export default async function ContactPage({ params }: { params: Promise<{ market: string; locale: string }> }) {
  const { market, locale: lCode } = await params;
  const locale = getLocale(lCode);
  const isAr = locale === "ar";
  const base = `/${getMarket(market).code}/${locale}`;
  return (
    <div className="container section-tight" style={{ maxWidth: 780 }}>
      <span className="eyebrow">{isAr ? "الدعم والتواصل" : "Support & contact"}</span>
      <h1 className="section-title mb-2">{isAr ? "تواصل مع فرع السيوف" : "Contact El-Seyouf branch"}</h1>
      <p className="text-sm text-secondary mb-6">
        {isAr
          ? "اختر القناة المناسبة. مواعيد الفرع المعلنة: يوميًا 11 صباحًا حتى 10 مساءً بتوقيت القاهرة، والعطلات قد تختلف فأكد قبل الزيارة."
          : "Choose the right channel. Declared branch hours: daily 11 AM to 10 PM Cairo time; holidays may differ, so confirm before visiting."}
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: 16 }} className="mb-6">
        <div className="panel">
          <h2 style={{ fontSize: "1.05rem" }}>{isAr ? "واتساب الفرع" : "Branch WhatsApp"}</h2>
          <p className="text-sm text-secondary"><bdi dir="ltr" className="font-bold">+20 127 477 7793</bdi></p>
          <a href="https://wa.me/201274777793" target="_blank" rel="noopener noreferrer" className="btn btn-dark btn-sm"
            aria-label={isAr ? "افتح واتساب فرع السيوف في نافذة جديدة" : "Open El-Seyouf WhatsApp in a new window"}>
            {isAr ? "افتح واتساب" : "Open WhatsApp"}
          </a>
          <p className="text-xs text-muted mt-2">
            {isAr ? "الرابط بيفتح محادثة عندك، لا يُرسل شيء تلقائيًا من الموقع." : "The link opens a chat on your device; nothing is sent automatically from this site."}
          </p>
        </div>
        <div className="panel">
          <h2 style={{ fontSize: "1.05rem" }}>{isAr ? "زيارة الفرع" : "Visit the branch"}</h2>
          <p className="text-sm text-secondary">{isAr ? "فرع السيوف، يوميًا 11 ص – 10 م بتوقيت القاهرة." : "El-Seyouf branch, daily 11 AM – 10 PM Cairo time."}</p>
          <Link href={`${base}/book`} className="btn btn-outline btn-sm">{isAr ? "احجز زيارة" : "Book a visit"}</Link>
        </div>
        <div className="panel">
          <h2 style={{ fontSize: "1.05rem" }}>{isAr ? "متابعة طلب أو شهادة" : "Track an order or certificate"}</h2>
          <p className="text-sm text-secondary">
            {isAr ? "برقم الطلب والهاتف، أو برمز الشهادة المطبوع على بطاقة القطعة." : "With the order number and phone, or the certificate code printed on the piece card."}
          </p>
          <div className="flex gap-2 flex-wrap">
            <Link href={`${base}/track`} className="btn btn-outline btn-sm">{isAr ? "تتبع طلب" : "Track order"}</Link>
            <Link href={`${base}/certificates/verify`} className="btn btn-outline btn-sm">{isAr ? "تحقق من شهادة" : "Verify certificate"}</Link>
          </div>
        </div>
      </div>
      <ServiceRequestForm
        requestType="contact"
        locale={locale}
        title="أرسل رسالة لفريق الخدمة"
        titleEn="Message the service team"
        desc="تحصل على رقم متابعة بعد الحفظ الناجح لتسهيل الرد عليك."
        descEn="You get a reference after the message is saved, so we can follow up."
        extraFields={[
          {
            key: "topic", label: "موضوع الرسالة", labelEn: "Topic", kind: "select", required: true,
            options: [
              { value: "piece", label: "استفسار عن قطعة", labelEn: "Question about a piece" },
              { value: "appointment", label: "موعد أو حجز", labelEn: "Appointment or booking" },
              { value: "order", label: "طلب قائم", labelEn: "Existing order" },
              { value: "repair_exchange", label: "صيانة أو استبدال", labelEn: "Repair or exchange" },
              { value: "other", label: "موضوع تاني", labelEn: "Something else" },
            ],
          },
          {
            key: "message", label: "تفاصيل الرسالة", labelEn: "Message details", kind: "textarea",
            required: true, minLength: 10, maxLength: 1000,
            hint: "اكتب رقم الطلب أو رمز القطعة إن وجد، من غير بيانات دفع.",
            hintEn: "Include an order number or piece code if you have one. No payment details.",
          },
        ]}
      />
    </div>
  );
}
