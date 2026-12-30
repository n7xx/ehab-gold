import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getProductDetail } from "@/lib/store-service";
import { getLocale, getMarket } from "@/lib/format";
import { refreshCatalogTables } from "@/lib/pg-sync";
import { ProductDetailClient } from "@/components/ProductDetailClient";

export const dynamic = "force-dynamic";

type Params = { market: string; locale: string; slug: string };

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { market, locale, slug } = await params;
  const m = getMarket(market);
  const loc = getLocale(locale);
  await refreshCatalogTables();
  const data = getProductDetail(slug, m.code);
  if (!data) return {};
  const isAr = loc === "ar";
  const name = isAr ? data.product.nameAr : data.product.nameEn;
  const desc = (isAr ? data.product.descriptionAr : data.product.descriptionEn) || name;
  const canonical = `/${m.code}/${loc}/products/${data.product.slug}`;
  return {
    title: name,
    description: desc.slice(0, 180),
    alternates: {
      canonical,
      languages: {
        "ar-EG": `/eg/ar/products/${data.product.slug}`,
        "en-EG": `/eg/en/products/${data.product.slug}`,
      },
    },
    openGraph: {
      title: name,
      description: desc.slice(0, 180),
      type: "website",
      images: data.product.imageUrl ? [{ url: data.product.imageUrl }] : undefined,
    },
    twitter: { card: "summary_large_image", title: name, description: desc.slice(0, 180) },
  };
}

export default async function ProductPage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<{ variantId?: string; qty?: string; sizeHis?: string; sizeHer?: string; engraveHis?: string; engraveHer?: string }> }) {
  const { market, locale, slug } = await params;
  const sp = await searchParams;
  const { variantId: initialVariantId } = sp;
  const m = getMarket(market);
  const loc = getLocale(locale);
  await refreshCatalogTables();
  const data = getProductDetail(slug, m.code, initialVariantId);
  if (!data) notFound();

  const isAr = loc === "ar";
  const prices = data.variants.map((v) => v.priceMinor).filter((p) => p > 0);
  const minPrice = prices.length ? Math.min(...prices) : 0;
  const inStock = data.variants.some((v) => v.availabilityState === "in_stock");
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: isAr ? data.product.nameAr : data.product.nameEn,
    description: isAr ? data.product.descriptionAr : data.product.descriptionEn,
    sku: data.product.skuPrefix,
    image: data.product.gallery,
    brand: { "@type": "Brand", name: isAr ? "قصر مجوهرات إيهاب وأخواته" : "EHAB GOLD" },
    offers: {
      "@type": "Offer",
      priceCurrency: data.currency,
      price: (minPrice / 100).toFixed(2),
      availability: inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: `/${m.code}/${loc}/products/${data.product.slug}`,
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <ProductDetailClient data={data} marketCode={m.code} locale={loc} initialVariantId={initialVariantId}
        initialCustomization={{ qty: sp.qty, sizeHis: sp.sizeHis, sizeHer: sp.sizeHer, engraveHis: sp.engraveHis, engraveHer: sp.engraveHer }} />
    </>
  );
}
