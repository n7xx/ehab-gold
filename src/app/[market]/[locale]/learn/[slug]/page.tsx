import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb, toPlain } from "@/lib/db";
import { getLocale, getMarket } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function LearnArticlePage({ params }: { params: Promise<{ market: string; locale: string; slug: string }> }) {
  const { market: mCode, locale: lCode, slug } = await params;
  const m = getMarket(mCode);
  const loc = getLocale(lCode);
  const isAr = loc === "ar";
  const a = toPlain<Record<string, unknown>>(getDb().prepare("SELECT * FROM learn_articles WHERE slug = ?").get(slug));
  if (!a) notFound();

  return (
    <div className="container section-tight" style={{ maxWidth: 820 }}>
      <Link href={`/${m.code}/${loc}/learn`} className="btn-link text-sm mb-4" style={{ display: "inline-block" }}>
        {isAr ? "← العودة لكل الأدلة" : "← Back to all guides"}
      </Link>
      <div className="panel">
        <span className="badge badge-gold mb-2">{String(a.category_tag)}</span>
        <h1 className="section-title mb-2">{isAr ? String(a.title_ar) : String(a.title_en)}</h1>
        <p className="text-xs text-muted mb-6">{String(a.author)} • {isAr ? "آخر مراجعة:" : "Reviewed:"} {String(a.reviewed_at)}</p>
        <p style={{ fontSize: "1.06rem", lineHeight: 1.9 }}>{isAr ? String(a.body_ar) : String(a.body_en)}</p>
      </div>
    </div>
  );
}
