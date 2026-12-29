import { ServiceRequestForm } from "@/components/ServiceRequestClient";

export default function RepairsPage() {
  return (
    <div className="container section-tight" style={{ maxWidth: 780 }}>
      <span className="eyebrow">الصيانة والورشة</span>
      <h1 className="section-title mb-2">تنظيف، تلميع، إصلاح، وتعديل مقاس</h1>
      <p className="text-sm text-secondary mb-6">
        نوّثق وزن وحالة كل قطعة عند الاستلام والتسليم مع اعتماد التكلفة مسبقًا قبل أي عمل بالورشة.
      </p>
      <ServiceRequestForm
        requestType="repair"
        title="تسجيل طلب صيانة"
        desc="احصل على رقم خدمة لمتابعة قطعتك في ورشة قصر إيهاب."
        extraFields={[
          { key: "service", label: "نوع الصيانة", placeholder: "توسيع / تضييق / لحام / تلميع" },
          { key: "notes", label: "وصف القطعة والعيار" },
        ]}
      />
    </div>
  );
}
