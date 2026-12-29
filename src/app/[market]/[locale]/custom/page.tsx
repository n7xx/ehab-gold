import { ServiceRequestForm } from "@/components/ServiceRequestClient";

export default function CustomDesignPage() {
  return (
    <div className="container section-tight" style={{ maxWidth: 780 }}>
      <span className="eyebrow">التصميم الخاص</span>
      <h1 className="section-title mb-2">اطلب تصميم قطعة خاصة لك</h1>
      <p className="text-sm text-secondary mb-6">
        نصدر لك عرض سعر تقديري ونطاق وزن معتمد ومدة تصنيع قبل البدء، ولا يُخصم أي فرق دون موافقتك.
      </p>
      <ServiceRequestForm
        requestType="custom"
        title="نموذج طلب تصميم خاص"
        desc="حدد العيار والميزانية التقديرية والمقاس المطلوب."
        extraFields={[
          { key: "karat", label: "العيار المطلوب", placeholder: "21 / 18" },
          { key: "budget", label: "الميزانية التقديرية (ج.م)", placeholder: "35000" },
          { key: "details", label: "وصف التصميم والمقاس" },
        ]}
      />
    </div>
  );
}
