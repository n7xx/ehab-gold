import Link from "next/link";
import { ServiceRequestForm } from "@/components/ServiceRequestClient";
import { getLocale, getMarket } from "@/lib/format";

export default async function RepairsPage({ params }: { params: Promise<{ market: string; locale: string }> }) {
  const { market, locale: lCode } = await params;
  const locale = getLocale(lCode);
  const isAr = locale === "ar";
  const base = `/${getMarket(market).code}/${locale}`;
  return (
    <div className="container section-tight" style={{ maxWidth: 780 }}>
      <span className="eyebrow">{isAr ? "الصيانة والورشة" : "Repairs & workshop"}</span>
      <h1 className="section-title mb-2">{isAr ? "تنظيف، تلميع، إصلاح، وتعديل مقاس" : "Cleaning, polishing, repair, and resizing"}</h1>
      <p className="text-sm text-secondary mb-6">
        {isAr
          ? "بنوثق وزن وحالة كل قطعة عند الاستلام والتسليم، وأي تكلفة بتتعتمد منك قبل أي عمل بالورشة."
          : "We record each piece's weight and condition at drop-off and collection, and any cost is approved by you before workshop work starts."}
      </p>
      <div className="panel mb-6">
        <h2 style={{ fontSize: "1.15rem", marginBottom: 8 }}>{isAr ? "رحلة قطعتك في الورشة" : "Your piece in the workshop"}</h2>
        <ol className="text-sm text-secondary" style={{ lineHeight: 2, margin: 0 }}>
          <li>{isAr ? "١. سجّل الطلب هنا وخد رقم متابعة، أو سلّم القطعة في فرع السيوف." : "1. Register the request here for a reference, or drop the piece at El-Seyouf."}</li>
          <li>{isAr ? "٢. معاينة وتوثيق الوزن والحالة قدامك عند الاستلام." : "2. Inspection, with weight and condition recorded in front of you."}</li>
          <li>{isAr ? "٣. عرض تكلفة ومدة تقديرية، ولا يبدأ الشغل إلا بعد اعتمادك." : "3. An estimated cost and duration; work starts only after your approval."}</li>
          <li>{isAr ? "٤. تنفيذ في الورشة ثم تسليم بنفس رقم المتابعة ومراجعة الوزن والحالة." : "4. Workshop work, then collection with the same reference and a weight/condition check."}</li>
        </ol>
        <p className="text-xs text-muted mt-3">
          {isAr
            ? "المدة والتكلفة بيختلفوا حسب نوع المشكلة والقطعة، فلا نعلن رقمًا ثابتًا هنا. تسجيل الطلب هنا مش تأكيد استلام للقطعة."
            : "Duration and cost depend on the issue and the piece, so we do not publish a fixed figure here. Registering a request is not confirmation that we received the piece."}{" "}
          <Link href={`${base}/contact`} className="btn-link">{isAr ? "اسأل الفرع قبل التسليم" : "Ask the branch before drop-off"}</Link>
        </p>
      </div>
      <ServiceRequestForm
        requestType="repair"
        locale={locale}
        title="تسجيل طلب صيانة"
        titleEn="Register a repair request"
        desc="احصل على رقم خدمة لمتابعة قطعتك في ورشة قصر إيهاب."
        descEn="Get a service reference to follow your piece in the Ehab Gold workshop."
        extraFields={[
          {
            key: "service", label: "نوع الصيانة", labelEn: "Repair type", kind: "select", required: true,
            options: [
              { value: "resize_up", label: "توسيع مقاس", labelEn: "Size up" },
              { value: "resize_down", label: "تضييق مقاس", labelEn: "Size down" },
              { value: "solder", label: "لحام / كسر", labelEn: "Soldering / break" },
              { value: "polish", label: "تنظيف وتلميع", labelEn: "Cleaning & polishing" },
              { value: "stone", label: "فص مفقود أو متحرك", labelEn: "Missing or loose stone" },
              { value: "clasp_chain", label: "قفل أو سلسلة", labelEn: "Clasp or chain" },
              { value: "other", label: "حاجة تانية (اشرح تحت)", labelEn: "Something else (describe below)" },
            ],
          },
          {
            key: "notes", label: "وصف القطعة والمشكلة", labelEn: "Piece and problem description", kind: "textarea",
            required: true, minLength: 10, maxLength: 800,
            hint: "مثال: دبلة عيار 21 مقاس 17، أو سلسلة عيار 18. اكتب رقم الطلب أو الشهادة لو موجود. لا تكتب بيانات دفع هنا.",
            hintEn: "Example: 21K band, size 17, or an 18K chain. Add an order or certificate reference if you have one. No payment details here.",
          },
          {
            key: "reference", label: "رقم طلب أو شهادة (لو موجود)", labelEn: "Order or certificate reference (if any)",
            maxLength: 60, placeholder: "EG-…", placeholderEn: "EG-…",
          },
        ]}
      />
    </div>
  );
}
