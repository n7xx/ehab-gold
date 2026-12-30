import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb, toPlain } from "@/lib/db";
import { getLocale, getMarket } from "@/lib/format";
import { LEARN_ARTICLES } from "../articles";

export const dynamic = "force-dynamic";

function fmtDate(iso: string, isAr: boolean) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(isAr ? "ar-EG" : "en-GB", {
    timeZone: "Africa/Cairo", year: "numeric", month: "long", day: "numeric",
  }).format(d);
}

export default async function LearnArticlePage({ params }: { params: Promise<{ market: string; locale: string; slug: string }> }) {
  const { market: mCode, locale: lCode, slug } = await params;
  const m = getMarket(mCode);
  const loc = getLocale(lCode);
  const isAr = loc === "ar";
  const base = `/${m.code}/${loc}`;
  const article = LEARN_ARTICLES.find((a) => a.slug === slug);

  if (article) {
    return (
      <div className="container section-tight" style={{ maxWidth: 820 }}>
        <Link href={`${base}/learn`} className="btn-link text-sm mb-4" style={{ display: "inline-block" }}>
          {isAr ? "العودة لكل الأدلة" : "Back to all guides"}
        </Link>
        <article className="panel">
          <span className="badge badge-gold mb-2">{isAr ? article.tagAr : article.tagEn}</span>
          <h1 className="section-title mb-2">{isAr ? article.titleAr : article.titleEn}</h1>
          <p className="text-xs text-muted mb-6">
            {isAr ? "فريق التحرير — قصر إيهاب" : "Ehab Gold editorial team"} • {isAr ? "آخر مراجعة:" : "Reviewed:"} {fmtDate(article.reviewedAt, isAr)}
            {" • "}{isAr ? "المصدر: منهجية تسعير وخدمات قصر إيهاب المعلنة" : "Source: Ehab Gold declared pricing methodology and services"}
          </p>
          {(isAr ? article.bodyAr : article.bodyEn).map((para, i) => (
            <p key={i} style={{ fontSize: "1.06rem", lineHeight: 1.9 }}>{para}</p>
          ))}
          <p className="text-xs text-muted mt-4">
            {isAr ? "أي أرقام في المقال أمثلة تعليمية ثابتة لشرح الطريقة، مش أسعار اليوم ولا وعد بربح. السعر الحي من صفحة الأسعار." : "Any figures in this guide are fixed teaching examples, not today's prices or a return promise. Live rates are on the prices page."}
          </p>
          <h2 style={{ fontSize: "1.1rem", marginTop: 20 }}>{isAr ? "الخطوة التالية" : "Next step"}</h2>
          <div className="flex gap-2 flex-wrap mt-2">
            {article.cta.map((c) => (
              <Link key={c.href} href={`${base}${c.href}`} className="btn btn-dark btn-sm">
                {isAr ? c.labelAr : c.labelEn}
              </Link>
            ))}
          </div>
        </article>
      </div>
    );
  }

  const a = toPlain<Record<string, unknown>>(getDb().prepare("SELECT * FROM learn_articles WHERE slug = ?").get(slug));
  if (!a) notFound();

  return (
    <div className="container section-tight" style={{ maxWidth: 820 }}>
      <Link href={`${base}/learn`} className="btn-link text-sm mb-4" style={{ display: "inline-block" }}>
        {isAr ? "العودة لكل الأدلة" : "Back to all guides"}
      </Link>
      <article className="panel">
        <span className="badge badge-gold mb-2">{String(a.category_tag)}</span>
        <h1 className="section-title mb-2">{isAr ? String(a.title_ar) : String(a.title_en)}</h1>
        <p className="text-xs text-muted mb-6">{String(a.author)} • {isAr ? "آخر مراجعة:" : "Reviewed:"} {fmtDate(String(a.reviewed_at), isAr)}</p>
        <p style={{ fontSize: "1.06rem", lineHeight: 1.9 }}>{isAr ? String(a.body_ar) : String(a.body_en)}</p>
        <p className="text-xs text-muted mt-4">
          {isAr ? "أي أرقام في المقال أمثلة تعليمية ثابتة، مش أسعار اليوم ولا وعد بربح." : "Any figures here are fixed teaching examples, not today's prices or a return promise."}
        </p>
        <h2 style={{ fontSize: "1.1rem", marginTop: 20 }}>{isAr ? "الخطوة التالية" : "Next step"}</h2>
        <div className="flex gap-2 flex-wrap mt-2">
          <Link href={`${base}/prices`} className="btn btn-outline btn-sm">{isAr ? "أسعار اليوم" : "Today's prices"}</Link>
          <Link href={`${base}/calculators/gold`} className="btn btn-outline btn-sm">{isAr ? "حاسبة الذهب" : "Gold calculator"}</Link>
        </div>
      </article>
    </div>
  );
}
