import { NextRequest, NextResponse } from "next/server";
import { queryCatalog } from "@/lib/store-service";
import { CATALOG_REFRESH_TABLES, durableRead } from "@/lib/pg-sync";
import { getFreshRateSnapshot } from "@/services/gold/price-refresh";

async function GET_handler(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  if (sp.get("market") && sp.get("market") !== "eg") {
    return NextResponse.json({ code: "NOT_FOUND", message: "Egypt market only" }, { status: 404 });
  }
  await getFreshRateSnapshot();
  const result = queryCatalog({
    q: sp.get("q") ?? undefined,
    category: sp.get("category") ?? undefined,
    karat: sp.get("karat") ? Number(sp.get("karat")) : undefined,
    color: sp.get("color") ?? undefined,
    style: sp.get("style") ?? undefined,
    minPriceMinor: sp.get("minPrice") ? Math.round(Number(sp.get("minPrice")) * 100) : undefined,
    maxPriceMinor: sp.get("maxPrice") ? Math.round(Number(sp.get("maxPrice")) * 100) : undefined,
    branchSlug: sp.get("branch") ?? undefined,
    sizeValue: sp.get("size") && Number.isFinite(Number(sp.get("size"))) ? Number(sp.get("size")) : undefined,
    lengthCm: sp.get("length") && Number.isFinite(Number(sp.get("length"))) ? Number(sp.get("length")) : undefined,
    availability: sp.get("availability") ?? undefined,
    sort: (sp.get("sort") as "relevance" | "newest" | "price_asc" | "price_desc" | "weight_asc" | "weight_desc" | "workmanship_asc") ?? "relevance",
    featured: sp.get("featured") === "1",
    isNew: sp.get("new") === "1",
    isBestseller: sp.get("bestseller") === "1",
    page: sp.get("page") ? Number(sp.get("page")) : 1,
    limit: sp.get("limit") ? Number(sp.get("limit")) : 24,
  });
  return NextResponse.json(result);
}

export async function GET(...args: Parameters<typeof GET_handler>) {
  return durableRead(() => GET_handler(...args), { refreshTables: CATALOG_REFRESH_TABLES });
}
