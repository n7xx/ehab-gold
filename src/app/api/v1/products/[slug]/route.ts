import { NextRequest, NextResponse } from "next/server";
import { getProductDetail } from "@/lib/store-service";

export async function GET(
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
