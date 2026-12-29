import Link from "next/link";
import { getDb, toPlainList } from "@/lib/db";
import { getLocale, getMarket } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function LearnIndexPage({ params }: { params: Promise<{ market: string; locale: string }> }) {
  const { market: mCode, locale: lCode } = await params;
  const m = getMarket(mCode);
  const loc = getLocale(lCode);
  const isAr = loc === "ar";
  const articles = toPlainList<Record<string, unknown>>(
    getDb().prepare("SELECT * FROM learn_articles ORDER BY reviewed_at DESC").all()
  );

  return (
    <div className="container section-tight">
      <span className="eyebrow">{isAr ? "المعرفة والثقة" : "Learn & Trust"}</span>
      <h1 className="section-title mb-6">{isAr ? "أدلة عملية لشراء الذهب بوعي" : "Practical Guides for Smart Gold Buying"}</h1>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 20 }}>
        {articles.map((a) => (
          <Link href={`/${m.code}/${loc}/learn/${a.slug}`} key={String(a.slug)} className="panel" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <span className="badge badge-gold" style={{ alignSelf: "flex-start" }}>{String(a.category_tag)}</span>
            <h2 style={{ fontSize: "1.2rem", margin: 0 }}>{isAr ? String(a.title_ar) : String(a.title_en)}</h2>
            <p className="text-sm text-secondary" style={{ margin: 0 }}>{isAr ? String(a.excerpt_ar) : String(a.excerpt_en)}</p>
            <span className="text-xs text-muted mt-2">{String(a.author)} • {String(a.reviewed_at)}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
