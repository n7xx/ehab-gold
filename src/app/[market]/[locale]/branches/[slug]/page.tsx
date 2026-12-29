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
          <div className="flex gap-3 flex-wrap">
            <Link href={`${base}/book`} className="btn btn-primary btn-lg"><Calendar size={17} /> {isAr ? "احجز زيارة" : "Book a Visit"}</Link>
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
