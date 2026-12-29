import { notFound } from "next/navigation";
import { getDb, toPlain } from "@/lib/db";
import { getLocale } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function PolicyPage({ params }: { params: Promise<{ market: string; locale: string; slug: string }> }) {
  const { locale: lCode, slug } = await params;
  const loc = getLocale(lCode);
  const isAr = loc === "ar";
  const p = toPlain<Record<string, unknown>>(getDb().prepare("SELECT * FROM policy_versions WHERE slug = ?").get(slug));
  if (!p) notFound();

  return (
    <div className="container section-tight" style={{ maxWidth: 820 }}>
      <div className="panel">
        <span className="badge badge-neutral mb-2">
          {isAr ? `الإصدار ${String(p.version)} • ساري من ${String(p.effective_date)}` : `Version ${String(p.version)} • Effective ${String(p.effective_date)}`}
        </span>
        <h1 className="section-title mb-4">{isAr ? String(p.title_ar) : String(p.title_en)}</h1>
        <p style={{ fontSize: "1.04rem", lineHeight: 1.9 }}>{isAr ? String(p.body_ar) : String(p.body_en)}</p>
      </div>
    </div>
  );
}
