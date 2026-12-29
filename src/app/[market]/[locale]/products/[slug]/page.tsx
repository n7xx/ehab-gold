import { notFound } from "next/navigation";
import { getProductDetail } from "@/lib/store-service";
import { getLocale, getMarket } from "@/lib/format";
import { ProductDetailClient } from "@/components/ProductDetailClient";

export const dynamic = "force-dynamic";

export default async function ProductPage({
  params,
}: {
  params: Promise<{ market: string; locale: string; slug: string }>;
}) {
  const { market, locale, slug } = await params;
  const m = getMarket(market);
  const loc = getLocale(locale);
  const data = getProductDetail(slug, m.code);
  if (!data) notFound();

  return <ProductDetailClient data={data} marketCode={m.code} locale={loc} />;
}
