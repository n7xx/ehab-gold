import { ServiceRequestForm } from "@/components/ServiceRequestClient";
import { getLocale } from "@/lib/format";

export default async function CustomDesignPage({ params }: { params: Promise<{ market: string; locale: string }> }) {
  const { locale: lCode } = await params;
  const locale = getLocale(lCode);
  const isAr = locale === "ar";
  return (
    <div className="container section-tight" style={{ maxWidth: 780 }}>
      <span className="eyebrow">{isAr ? "التصميم الخاص" : "Custom design"}</span>
      <h1 className="section-title mb-2">{isAr ? "اطلب تصميم قطعة خاصة لك" : "Request a piece designed for you"}</h1>
      <p className="text-sm text-secondary mb-6">
        {isAr
          ? "اكتب نوع القطعة والعيار والمقاس والميزانية التقريبية. السعر والمدة بيتأكدوا معاك قبل موافقتك على التنفيذ، وتسجيل الطلب هنا مش التزام شراء ولا بدء تصنيع."
          : "Describe the piece, karat, size, and approximate budget. Price and timing are confirmed with you before you approve production; sending this request is not a purchase commitment or a production start."}
      </p>
      <ServiceRequestForm
        requestType="custom"
        locale={locale}
        title="نموذج طلب تصميم خاص"
        titleEn="Custom design request"
        desc="حدد العيار والميزانية التقديرية والمقاس المطلوب، أو اختار «مش متأكد» وهنساعدك في الفرع."
        descEn="Pick a karat, approximate budget, and size, or choose “Not sure” and we will help in branch."
        extraFields={[
          { key: "karat", label: "العيار المطلوب", labelEn: "Karat", kind: "karat" },
          {
            key: "budget", label: "الميزانية التقريبية (ج.م)", labelEn: "Approximate budget (EGP)", kind: "budget",
            placeholder: "35000", placeholderEn: "35000",
            hint: "رقم أكبر من صفر، أو سيبها فاضية لو لسه مش محدد. دي ميزانية استرشادية مش عرض سعر.",
            hintEn: "A positive amount, or leave empty if undecided. This is a guide budget, not a quote.",
          },
          {
            key: "size", label: "المقاس المطلوب", labelEn: "Size", maxLength: 40,
            placeholder: "مقاس 17 / 18 سم / مش عارف المقاس", placeholderEn: "Size 17 / 18 cm / not sure",
            hint: "لو مش عارف المقاس اكتب كده صراحة، وهنقيس في الفرع قبل التنفيذ.",
            hintEn: "If you do not know the size, say so; we measure in branch before production.",
          },
          {
            key: "details", label: "وصف التصميم", labelEn: "Design description", kind: "textarea",
            required: true, minLength: 15, maxLength: 1200,
            hint: "نوع القطعة، الشكل اللي في بالك، أي نقش أو فصوص، والمناسبة. رفع صورة مرجعية بيتم في الفرع أو واتساب لو احتجناه، مش هنا.",
            hintEn: "Piece type, the look you have in mind, any engraving or stones, and the occasion. Reference photos are shared in branch or on WhatsApp if needed, not here.",
          },
        ]}
      />
    </div>
  );
}
