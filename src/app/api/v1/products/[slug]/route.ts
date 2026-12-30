import { NextRequest, NextResponse } from "next/server";
import { getProductDetail } from "@/lib/store-service";
import { CATALOG_REFRESH_TABLES, durableRead } from "@/lib/pg-sync";

async function GET_handler(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const market = req.nextUrl.searchParams.get("market") ?? "eg";
  const detail = getProductDetail(slug, market);
  if (!detail) {
    return NextResponse.json({ code: "NOT_FOUND", messageAr: "القطعة غير موجودة.", messageEn: "Product not found." }, { status: 404 });
  }
  return NextResponse.json(detail);
}

export async function GET(...args: Parameters<typeof GET_handler>) {
  return durableRead(() => GET_handler(...args), { refreshTables: CATALOG_REFRESH_TABLES });
}
