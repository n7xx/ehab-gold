import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb, toPlain } from "@/lib/db";
import { getLocale, getMarket } from "@/lib/format";

export const dynamic = "force-dynamic";

function fmtDate(iso: string, isAr: boolean) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(isAr ? "ar-EG" : "en-GB", {
    timeZone: "Africa/Cairo", year: "numeric", month: "long", day: "numeric",
  }).format(d);
}

export default async function PolicyPage({ params }: { params: Promise<{ market: string; locale: string; slug: string }> }) {
  const { market: mCode, locale: lCode, slug } = await params;
  const market = getMarket(mCode);
  const loc = getLocale(lCode);
  const isAr = loc === "ar";
  const base = `/${market.code}/${loc}`;
  const p = toPlain<Record<string, unknown>>(getDb().prepare("SELECT * FROM policy_versions WHERE slug = ?").get(slug));
  if (!p) notFound();
  const body = isAr ? String(p.body_ar) : String(p.body_en);
  const isDemoPolicy = /demo/i.test(String(p.version));
  const paragraphs = body.split(/\n{2,}/).map((x) => x.trim()).filter(Boolean);

  return (
    <div className="container section-tight" style={{ maxWidth: 820 }}>
      <div className="panel">
        <span className="badge badge-neutral mb-2">
          {isAr
            ? `الإصدار ${String(p.version)} • ساري من ${fmtDate(String(p.effective_date), true)}`
            : `Version ${String(p.version)} • Effective ${fmtDate(String(p.effective_date), false)}`}
        </span>
        <h1 className="section-title mb-4">{isAr ? String(p.title_ar) : String(p.title_en)}</h1>

        <div className="panel-ivory mb-4">
          <h2 style={{ fontSize: "1.05rem", marginBottom: 6 }}>{isAr ? "ببساطة" : "In plain terms"}</h2>
          <p className="text-sm text-secondary" style={{ margin: 0 }}>
            {isDemoPolicy
              ? (isAr
                ? "دي نسخة عرض تجريبية من النص، مش سياسة نهائية معتمدة من المحل، فما تعتمدش عليها كحقوق أو رسوم أو مدد ملزمة. قبل أي شراء أو حجز أو دفع، اسأل فرع السيوف: إيه اللي ينطبق، وإمتى، وإزاي، ومين يدفع إيه، وإيه الاستثناءات، وخد الإجابة مكتوبة في فاتورتك أو عقدك."
                : "This is a demo version of the text, not a final policy approved by the store, so do not rely on it for binding rights, fees, or deadlines. Before buying, booking, or paying, ask El-Seyouf: what applies, when, how, who pays what, and what the exceptions are, and get the answer in writing on your invoice or contract.")
              : (isAr
                ? "دي السياسة المعتمدة بنصها الكامل تحت. لو أي بند مش واضح، اسأل فرع السيوف قبل الشراء أو الحجز، وحقوقك القانونية محفوظة في كل الأحوال."
                : "This is the approved policy in full below. If any clause is unclear, ask El-Seyouf branch before buying or booking; your legal rights stand regardless.")}
          </p>
          {isDemoPolicy && (
            <span className="badge badge-amber mt-2">{isAr ? "نسخة تجريبية، تحتاج اعتماد المحل قبل الإطلاق" : "Demo version, needs store approval before launch"}</span>
          )}
        </div>

        {paragraphs.length > 1 ? (
          paragraphs.map((para, i) => (
            <p key={i} style={{ fontSize: "1.04rem", lineHeight: 1.9 }}>{para}</p>
          ))
        ) : (
          <p style={{ fontSize: "1.04rem", lineHeight: 1.9 }}>{body}</p>
        )}

        <hr className="divider" />
        <div className="flex gap-2 flex-wrap">
          <Link href={`${base}/prices`} className="btn btn-outline btn-sm">{isAr ? "الأسعار" : "Prices"}</Link>
          <Link href={`${base}/book`} className="btn btn-outline btn-sm">{isAr ? "حجز زيارة" : "Book a visit"}</Link>
          <Link href={`${base}/track`} className="btn btn-outline btn-sm">{isAr ? "تتبع طلب" : "Track order"}</Link>
          <Link href={`${base}/contact`} className="btn btn-dark btn-sm">{isAr ? "الدعم والتواصل" : "Support"}</Link>
        </div>
      </div>
    </div>
  );
}
