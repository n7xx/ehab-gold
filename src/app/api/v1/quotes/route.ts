import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createQuoteForLines } from "@/lib/store-service";
import { generateOwnerToken, getOwnerToken, OWNER_COOKIE } from "@/lib/auth";
import { durableMutation } from "@/lib/pg-sync";
import { getFreshRateSnapshot } from "@/services/gold/price-refresh";

const QuoteSchema = z.object({
  items: z.array(
    z.object({
      productId: z.string().min(1),
      variantId: z.string().min(1),
      unitId: z.string().nullable().optional(),
      quantity: z.number().int().min(1).max(50),
      options: z.record(z.string(), z.unknown()).nullable().optional(),
    })
  ).min(1),
  idempotencyKey: z.string().min(6).max(120).optional(),
  couponCode: z.string().nullable().optional(),
  fulfillmentMethod: z.enum(["delivery", "pickup"]).optional(),
  governorate: z.string().optional(),
  giftWrap: z.boolean().optional(),
});

async function POST_handler(req: NextRequest) {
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

    await getFreshRateSnapshot();
    const result = createQuoteForLines({
      ownerToken: owner,
      ...parsed.data,
    });

    if (!result.ok) {
      return NextResponse.json(result, { status: result.status });
    }

    const res = NextResponse.json(result);
    if (setCookie) {
      res.cookies.set(OWNER_COOKIE, owner, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30 });
    }
    return res;
  } catch (err) {
    return NextResponse.json({ code: "BAD_REQUEST", message: err instanceof Error ? err.message : "Invalid request" }, { status: 400 });
  }
}

export async function POST(...args: Parameters<typeof POST_handler>) {
  return durableMutation(() => POST_handler(...args));
}
