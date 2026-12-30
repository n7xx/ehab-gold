import Link from "next/link";
import { notFound } from "next/navigation";
import Image from "next/image";
import { MapPin, Clock, Phone, Calendar } from "lucide-react";
import { getPublicBranches } from "@/lib/store-service";
import { getLocale, getMarket, isBranchOpenNow } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function BranchDetailPage({
  params,
}: {
  params: Promise<{ market: string; locale: string; slug: string }>;
}) {
  const { market: mCode, locale: lCode, slug } = await params;
  const market = getMarket(mCode);
  const locale = getLocale(lCode);
  const isAr = locale === "ar";
  const base = `/${market.code}/${locale}`;
  const branch = getPublicBranches().find((b) => b.slug === slug);
  if (!branch) notFound();
  const open = branch ? isBranchOpenNow(branch.open_hour, branch.close_hour, branch.timezone) : true;

  return (
    <div className="container section-tight">
      <div className="editorial-split">
        <div>
          <span className="eyebrow">{isAr ? "الفروع المعتمدة" : "Flagship Branch"}</span>
          <h1 className="section-title mb-3">{isAr ? branch.name_ar : branch.name_en}</h1>
          <span className={`badge ${open ? "badge-emerald" : "badge-amber"} mb-4`}>
            {open ? (isAr ? "مفتوح الآن • 11 ص – 10 م" : "Open Now • 11 AM – 10 PM") : (isAr ? "مغلق حاليًا" : "Closed Now")}
          </span>
          <div className="flex-col gap-3 text-sm mt-4 mb-6">
            <div className="flex items-start gap-2"><MapPin size={18} color="#79531D" /><span>{isAr ? branch.address_ar : branch.address_en}</span></div>
            <div className="flex items-start gap-2"><Clock size={18} color="#79531D" /><span>{isAr ? "يوميًا من 11:00 صباحًا حتى 10:00 مساءً بتوقيت القاهرة (Africa/Cairo)" : "Daily 11:00 AM – 10:00 PM (Africa/Cairo)"}</span></div>
            <div className="flex items-start gap-2"><Phone size={18} color="#79531D" /><bdi dir="ltr">{branch.phone}</bdi></div>
          </div>
          <div className="panel-ivory mb-6">
            <h2 style={{ fontSize: "1.05rem", marginBottom: 6 }}>{isAr ? "خدمات الفرع" : "Branch services"}</h2>
            <p className="text-sm text-secondary" style={{ margin: 0 }}>
              {isAr
                ? "تجربة شبكة وقياس مقاسات، تقييم واستبدال ذهب قديم بالفحص، صيانة وتلميع وتعديل مقاس، ونقش حسب الطلب. الأسعار لحظية من صفحة الأسعار، والتقييم النهائي بعد الفحص."
                : "Shabka try-on and sizing, inspected old-gold valuation and exchange, repair/polish/resizing, and made-to-order engraving. Live rates are on the prices page; final valuation follows inspection."}
            </p>
            <div className="flex gap-2 flex-wrap mt-3">
              <Link href={`${base}/prices`} className="btn btn-outline btn-sm">{isAr ? "أسعار اليوم" : "Today's prices"}</Link>
              <Link href={`${base}/exchange`} className="btn btn-outline btn-sm">{isAr ? "الاستبدال" : "Exchange"}</Link>
              <Link href={`${base}/repairs`} className="btn btn-outline btn-sm">{isAr ? "الصيانة" : "Repairs"}</Link>
              <Link href={`${base}/contact`} className="btn btn-outline btn-sm">{isAr ? "تواصل" : "Contact"}</Link>
            </div>
          </div>
          <div className="flex gap-3 flex-wrap">
            <Link href={`${base}/book`} className="btn btn-primary btn-lg"><Calendar size={17} /> {isAr ? "احجز زيارة" : "Book a Visit"}</Link>
            {branch.phone && (
              <a href={`tel:${branch.phone.replace(/[^+0-9]/g, "")}`} className="btn btn-outline btn-lg">
                <Phone size={17} /> {isAr ? "اتصل بالفرع" : "Call branch"}
              </a>
            )}
            {branch.maps_url && (
              <a href={branch.maps_url} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-lg">
                {isAr ? "الاتجاهات على الخريطة" : "Directions"}
              </a>
            )}
          </div>
        </div>
        <div>
          <Image src="/images/branch-seyouf.svg" alt={branch.name_ar} className="editorial-split-img"  width={800} height={1000} sizes="(max-width: 768px) 100vw, 50vw"  unoptimized />
        </div>
      </div>
    </div>
  );
}
