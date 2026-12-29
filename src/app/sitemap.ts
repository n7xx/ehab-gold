import type { MetadataRoute } from "next";

const siteUrl = (process.env.APP_URL || "https://ehab-gold.vercel.app").replace(/\/$/, "");

const paths = [
  "",
  "/shop",
  "/prices",
  "/pricing-methodology",
  "/bridal/builder",
  "/bullion/bars",
  "/bullion/compare",
  "/bullion/planner",
  "/calculators/gold",
  "/gifts/finder",
  "/learn",
  "/branches/seyouf",
  "/book",
  "/jewelry/rings",
  "/jewelry/bands",
  "/jewelry/necklaces",
  "/jewelry/bangles",
  "/jewelry/sets",
  "/contact",
  "/custom",
  "/engraving",
  "/exchange",
  "/repairs",
  "/size-guide",
];

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const entries: MetadataRoute.Sitemap = [];
  for (const locale of ["ar", "en"] as const) {
    for (const path of paths) {
      entries.push({
        url: `${siteUrl}/eg/${locale}${path}`,
        lastModified: now,
        changeFrequency: path === "/prices" ? "hourly" : "weekly",
        priority: path === "" ? 1 : path === "/shop" || path === "/prices" ? 0.9 : 0.7,
        alternates: {
          languages: {
            "ar-EG": `${siteUrl}/eg/ar${path}`,
            "en-EG": `${siteUrl}/eg/en${path}`,
          },
        },
      });
    }
  }
  return entries;
}
