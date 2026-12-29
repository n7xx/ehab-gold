import type { MetadataRoute } from "next";

const siteUrl = process.env.APP_URL || "https://ehab-gold.vercel.app";
const isDemo = process.env.DEMO_MODE === "true";

export default function robots(): MetadataRoute.Robots {
  if (isDemo) {
    return { rules: [{ userAgent: "*", disallow: "/" }] };
  }
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/api/", "/*/cart", "/*/checkout", "/*/account"],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
