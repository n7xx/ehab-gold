import Link from "next/link";
import { ServiceRequestForm } from "@/components/ServiceRequestClient";
import { getLocale, getMarket } from "@/lib/format";

export default async function RepairsPage({ params }: { params: Promise<{ market: string; locale: string }> }) {
  const { market, locale } = await params;
  const base = `/${getMarket(market).code}/${getLocale(locale)}`;
  return (
    <div className="container section-tight" style={{ maxWidth: 780 }}>
      <span className="eyebrow">الصيانة والورشة</span>
      <h1 className="section-title mb-2">تنظيف، تلميع، إصلاح، وتعديل مقاس</h1>
      <p className="text-sm text-secondary mb-6">
        بنوثق وزن وحالة كل قطعة عند الاستلام والتسليم، وأي تكلفة بتتعتمد منك قبل أي عمل بالورشة.
      </p>
      <div className="panel mb-6">
        <h2 style={{ fontSize: "1.15rem", marginBottom: 8 }}>رحلة قطعتك في الورشة</h2>
        <ol className="text-sm text-secondary" style={{ lineHeight: 2, margin: 0 }}>
          <li>١. سجّل الطلب هنا وخد رقم متابعة، أو سلّم القطعة في فرع السيوف.</li>
          <li>٢. معاينة وتوثيق الوزن والحالة قدامك عند الاستلام.</li>
          <li>٣. عرض تكلفة ومدة تقديرية، ولا يبدأ الشغل إلا بعد اعتمادك.</li>
          <li>٤. تنفيذ في الورشة ثم تسليم بنفس رقم المتابعة ومراجعة الوزن والحالة.</li>
        </ol>
        <p className="text-xs text-muted mt-3">
          المدة والتكلفة بيختلفوا حسب نوع المشكلة والقطعة، فلا نعلن رقمًا ثابتًا هنا.{" "}
          <Link href={`${base}/contact`} className="btn-link">اسأل الفرع قبل التسليم</Link>
        </p>
      </div>
      <ServiceRequestForm
        requestType="repair"
        title="تسجيل طلب صيانة"
        desc="احصل على رقم خدمة لمتابعة قطعتك في ورشة قصر إيهاب."
        extraFields={[
          { key: "service", label: "نوع المشكلة / الصيانة", placeholder: "توسيع / تضييق / لحام / تلميع / فص مفقود", required: true },
          { key: "notes", label: "وصف القطعة والعيار", hint: "مثال: دبلة عيار 21 مقاس 17، أو سلسلة عيار 18. لا تكتب بيانات دفع هنا." },
        ]}
      />
    </div>
  );
}
