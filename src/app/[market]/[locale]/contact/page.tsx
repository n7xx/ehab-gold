import { ServiceRequestForm } from "@/components/ServiceRequestClient";

export default function ContactPage() {
  return (
    <div className="container section-tight" style={{ maxWidth: 780 }}>
      <span className="eyebrow">الدعم والتواصل</span>
      <h1 className="section-title mb-2">تواصل مع فرع السيوف</h1>
      <p className="text-sm text-secondary mb-6">
        واتساب الفرع (بدون إرسال تلقائي في العرض): <bdi dir="ltr" className="font-bold">+20 127 477 7793</bdi>
      </p>
      <ServiceRequestForm
        requestType="contact"
        title="أرسل رسالة لفريق الخدمة"
        desc="تحصل على رقم متابعة لتسهيل الرد عليك."
        extraFields={[
          { key: "topic", label: "موضوع الرسالة", placeholder: "استفسار عن قطعة / موعد / طلب" },
          { key: "message", label: "تفاصيل الرسالة" },
        ]}
      />
    </div>
  );
}
