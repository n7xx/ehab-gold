import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "قصر مجوهرات إيهاب وأخواته | EHAB GOLD",
    short_name: "EHAB GOLD",
    description: "منصة قصر مجوهرات إيهاب وأخواته لشراء الذهب والمشغولات والسبائك بشفافية السعر والوزن والمصنعية.",
    start_url: "/eg/ar",
    display: "standalone",
    background_color: "#12100c",
    theme_color: "#12100c",
    lang: "ar",
    dir: "rtl",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
