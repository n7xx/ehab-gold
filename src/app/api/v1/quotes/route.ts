import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createQuoteForLines } from "@/lib/store-service";
import { generateOwnerToken, getOwnerToken, OWNER_COOKIE } from "@/lib/auth";

const QuoteSchema = z.object({
  items: z.array(
    z.object({
      productId: z.string().min(1),
      variantId: z.string().min(1),
      unitId: z.string().nullable().optional(),
      quantity: z.number().int().min(1).max(50),
      engravingFeeMinor: z.number().int().min(0).optional(),
    })
  ).min(1),
  couponCode: z.string().nullable().optional(),
  fulfillmentMethod: z.enum(["delivery", "pickup"]).optional(),
  governorate: z.string().optional(),
  giftWrap: z.boolean().optional(),
  settledDepositMinor: z.number().int().min(0).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = QuoteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { code: "VALIDATION_ERROR", details: parsed.error.flatten() },
        { status: 422 }
      );
    }

    let owner = await getOwnerToken();
    let setCookie = false;
    if (!owner) {
      owner = generateOwnerToken();
      setCookie = true;
    }

    const result = createQuoteForLines({
      ownerToken: owner,
      ...parsed.data,
    });

    if (!result.ok) {
      return NextResponse.json(result, { status: result.status });
    }

    const res = NextResponse.json(result);
    if (setCookie) {
      res.cookies.set(OWNER_COOKIE, owner, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
    }
    return res;
  } catch (err) {
    return NextResponse.json({ code: "BAD_REQUEST", message: err instanceof Error ? err.message : "Invalid request" }, { status: 400 });
  }
}
