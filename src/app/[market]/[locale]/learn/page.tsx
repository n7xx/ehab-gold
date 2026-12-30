import Link from "next/link";
import { getDb, toPlainList } from "@/lib/db";
import { getLocale, getMarket } from "@/lib/format";
import { LEARN_ARTICLES } from "./articles";

export const dynamic = "force-dynamic";

function fmtDate(iso: string, isAr: boolean) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(isAr ? "ar-EG" : "en-GB", {
    timeZone: "Africa/Cairo", year: "numeric", month: "long", day: "numeric",
  }).format(d);
}

export default async function LearnIndexPage({ params }: { params: Promise<{ market: string; locale: string }> }) {
  const { market: mCode, locale: lCode } = await params;
  const m = getMarket(mCode);
  const loc = getLocale(lCode);
  const isAr = loc === "ar";
  const dbArticles = toPlainList<Record<string, unknown>>(
    getDb().prepare("SELECT * FROM learn_articles ORDER BY reviewed_at DESC").all()
  ).filter((a) => !LEARN_ARTICLES.some((x) => x.slug === String(a.slug)));

  return (
    <div className="container section-tight">
      <span className="eyebrow">{isAr ? "المعرفة والثقة" : "Learn & Trust"}</span>
      <h1 className="section-title mb-2">{isAr ? "أدلة عملية لشراء الذهب بوعي" : "Practical Guides for Smart Gold Buying"}</h1>
      <p className="text-sm text-secondary mb-6">
        {isAr
          ? "محتوى أصلي من فريق قصر إيهاب مرتبط بقرار شراء أو تقييم أو حجز، بلا أخبار منسوخة ولا وعود ربح."
          : "Original Ehab Gold guides tied to a buying, valuation, or booking decision. No copied news, no return promises."}
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 20 }}>
        {LEARN_ARTICLES.map((a) => (
          <Link href={`/${m.code}/${loc}/learn/${a.slug}`} key={a.slug} className="panel learn-card" style={{ display: "flex", flexDirection: "column", gap: 8 }} aria-label={isAr ? `اقرأ دليل: ${a.titleAr}` : `Read guide: ${a.titleEn}`}>
            <span className="badge badge-gold" style={{ alignSelf: "flex-start" }}>{isAr ? a.tagAr : a.tagEn}</span>
            <h2 style={{ fontSize: "1.2rem", margin: 0 }}>{isAr ? a.titleAr : a.titleEn}</h2>
            <p className="text-sm text-secondary" style={{ margin: 0 }}>{isAr ? a.excerptAr : a.excerptEn}</p>
            <span className="text-xs text-muted mt-2">
              {isAr ? "فريق التحرير — قصر إيهاب" : "Ehab Gold editorial team"} • {isAr ? "آخر مراجعة:" : "Reviewed:"} {fmtDate(a.reviewedAt, isAr)}
            </span>
          </Link>
        ))}
        {dbArticles.map((a) => (
          <Link href={`/${m.code}/${loc}/learn/${a.slug}`} key={String(a.slug)} className="panel learn-card" style={{ display: "flex", flexDirection: "column", gap: 8 }} aria-label={isAr ? `اقرأ دليل: ${String(a.title_ar)}` : `Read guide: ${String(a.title_en)}`}>
            <span className="badge badge-gold" style={{ alignSelf: "flex-start" }}>{String(a.category_tag)}</span>
            <h2 style={{ fontSize: "1.2rem", margin: 0 }}>{isAr ? String(a.title_ar) : String(a.title_en)}</h2>
            <p className="text-sm text-secondary" style={{ margin: 0 }}>{isAr ? String(a.excerpt_ar) : String(a.excerpt_en)}</p>
            <span className="text-xs text-muted mt-2">{String(a.author)} • {fmtDate(String(a.reviewed_at), isAr)}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
